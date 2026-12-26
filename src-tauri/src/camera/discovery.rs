use crate::process::external_runner::{AdbServiceError, run_adb_command};
use crate::scrcpy::server_manager::ScrcpyServerManager;
use crate::scrcpy::version::{SCRCPY_DEVICE_SERVER_PATH, SCRCPY_MAIN_CLASS, SCRCPY_SERVER_VERSION};
use crate::services::adb_parser::validate_serial;
use serde::{Deserialize, Serialize};
use std::path::Path;

const CAMERA_DISCOVERY_TIMEOUT_MS: u64 = 8_000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CameraDeviceInfo {
    pub id: String,
    pub facing: String,
    pub max_resolution: String,
    pub width: u32,
    pub height: u32,
    pub fps_list: Vec<u32>,
    pub zoom_range: Option<String>,
    pub label: String,
}

pub struct CameraDiscovery;

impl CameraDiscovery {
    /// Queries available cameras from the target device using `scrcpy-server` v5.0.1.
    pub async fn list_cameras(
        adb_binary: &Path,
        raw_serial: &str,
        server_binary: &Path,
    ) -> Result<Vec<CameraDeviceInfo>, AdbServiceError> {
        let serial = validate_serial(raw_serial)?;

        // Ensure server is pushed to device
        ScrcpyServerManager::push_server_to_device(adb_binary, &serial, server_binary).await?;

        let classpath_env = format!("CLASSPATH={SCRCPY_DEVICE_SERVER_PATH}");
        let args = [
            "-s",
            serial.as_str(),
            "shell",
            classpath_env.as_str(),
            "app_process",
            "/",
            SCRCPY_MAIN_CLASS,
            SCRCPY_SERVER_VERSION,
            "list_cameras=true",
        ];

        let output = run_adb_command(adb_binary, &args, CAMERA_DISCOVERY_TIMEOUT_MS).await?;
        let combined = format!("{}\n{}", output.stdout, output.stderr);
        let cameras = parse_scrcpy_camera_list(&combined);

        // Fallback default list if parser found none (e.g. older Android versions)
        if cameras.is_empty() {
            Ok(vec![
                CameraDeviceInfo {
                    id: "0".to_string(),
                    facing: "back".to_string(),
                    max_resolution: "1920x1080".to_string(),
                    width: 1920,
                    height: 1080,
                    fps_list: vec![30],
                    zoom_range: None,
                    label: "Cámara Trasera (Predeterminada)".to_string(),
                },
                CameraDeviceInfo {
                    id: "1".to_string(),
                    facing: "front".to_string(),
                    max_resolution: "1280x720".to_string(),
                    width: 1280,
                    height: 720,
                    fps_list: vec![30],
                    zoom_range: None,
                    label: "Cámara Frontal (Predeterminada)".to_string(),
                },
            ])
        } else {
            Ok(cameras)
        }
    }
}

/// Parses standard `scrcpy --list-cameras` stdout/stderr output into structured items.
pub fn parse_scrcpy_camera_list(raw_output: &str) -> Vec<CameraDeviceInfo> {
    let mut results = Vec::new();

    for line in raw_output.lines() {
        let trimmed = line.trim();
        // Look for lines containing `--camera-id=`
        let Some(pos) = trimmed.find("--camera-id=") else {
            continue;
        };

        let rest = &trimmed[pos + "--camera-id=".len()..];
        // Parse ID (until space or opening parenthesis)
        let id_part = rest
            .split_whitespace()
            .next()
            .unwrap_or("")
            .trim_matches(|c: char| c == '(' || c == ')' || c.is_whitespace());

        if id_part.is_empty() {
            continue;
        }

        let mut facing = "back".to_string();
        let mut max_res = "1920x1080".to_string();
        let mut width = 1920u32;
        let mut height = 1080u32;
        let mut fps_list = vec![30u32];
        let mut zoom_range = None;

        if let Some(open_paren) = trimmed.find('(') {
            if let Some(close_paren) = trimmed.rfind(')') {
                if close_paren > open_paren {
                    let inside = &trimmed[open_paren + 1..close_paren];
                    let segments: Vec<&str> = inside.split(',').map(str::trim).collect();

                    let mut i = 0;
                    while i < segments.len() {
                        let seg = segments[i];

                        if seg == "back" || seg == "front" || seg == "external" {
                            facing = seg.to_string();
                        } else if seg.contains('x') && seg.chars().any(|c| c.is_ascii_digit()) {
                            let parts: Vec<&str> = seg.split('x').map(str::trim).collect();
                            if parts.len() == 2 {
                                if let (Ok(w), Ok(h)) =
                                    (parts[0].parse::<u32>(), parts[1].parse::<u32>())
                                {
                                    width = w;
                                    height = h;
                                    max_res = format!("{w}x{h}");
                                }
                            }
                        } else if seg.starts_with("fps=") || seg.contains("fps={") {
                            // Collect fps list across commas until '}'
                            let mut fps_str = seg.to_string();
                            while !fps_str.contains('}') && i + 1 < segments.len() {
                                i += 1;
                                fps_str.push_str(", ");
                                fps_str.push_str(segments[i]);
                            }

                            if let (Some(start), Some(end)) = (fps_str.find('{'), fps_str.find('}'))
                            {
                                let nums_str = &fps_str[start + 1..end];
                                let parsed_fps: Vec<u32> = nums_str
                                    .split(',')
                                    .filter_map(|s| s.trim().parse::<u32>().ok())
                                    .collect();
                                if !parsed_fps.is_empty() {
                                    fps_list = parsed_fps;
                                }
                            }
                        } else if seg.starts_with("zoom-range=") {
                            // Collect zoom-range across commas until ']'
                            let mut zoom_str = seg.to_string();
                            while !zoom_str.contains(']') && i + 1 < segments.len() {
                                i += 1;
                                zoom_str.push_str(", ");
                                zoom_str.push_str(segments[i]);
                            }

                            if let Some(idx) = zoom_str.find('=') {
                                zoom_range = Some(zoom_str[idx + 1..].trim().to_string());
                            }
                        }

                        i += 1;
                    }
                }
            }
        }

        let facing_label = match facing.as_str() {
            "front" => "Frontal (Selfie)",
            "external" => "Externa",
            _ => "Trasera (Principal)",
        };

        let label = format!("Cámara {} [{}] - {}", facing_label, id_part, max_res);

        results.push(CameraDeviceInfo {
            id: id_part.to_string(),
            facing,
            max_resolution: max_res,
            width,
            height,
            fps_list,
            zoom_range,
            label,
        });
    }

    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_scrcpy_list_cameras_output_accurately() {
        let sample = r#"
[server] INFO: Device: [Xiaomi] Xiaomi 25069PTEBG (Android 16)
[server] INFO: List of cameras:
    --camera-id=0    (back, 4096x3072, fps={10, 15, 20, 24, 30}, zoom-range=[0.6, 10])
    --camera-id=1    (front, 3280x2464, fps={10, 15, 20, 24, 30}, zoom-range=[1, 10])
    --camera-id=2    (back, 4096x3072, fps={10, 15, 20, 24, 30}, zoom-range=[1, 10])
        "#;

        let list = parse_scrcpy_camera_list(sample);
        assert_eq!(list.len(), 3);

        assert_eq!(list[0].id, "0");
        assert_eq!(list[0].facing, "back");
        assert_eq!(list[0].width, 4096);
        assert_eq!(list[0].height, 3072);
        assert_eq!(list[0].fps_list, vec![10, 15, 20, 24, 30]);
        assert_eq!(list[0].zoom_range, Some("[0.6, 10]".to_string()));

        assert_eq!(list[1].id, "1");
        assert_eq!(list[1].facing, "front");
        assert_eq!(list[1].width, 3280);
        assert_eq!(list[1].height, 2464);
        assert_eq!(list[1].zoom_range, Some("[1, 10]".to_string()));
    }
}
