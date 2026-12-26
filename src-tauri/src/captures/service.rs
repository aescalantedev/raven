use crate::activity::logger::ActivityLogger;
use crate::captures::gallery_store::GalleryStore;
use crate::captures::models::{MediaCaptureItem, MediaCaptureKind};
use crate::process::external_runner::{
    AdbErrorCode, AdbServiceError, run_adb_command, run_adb_command_bytes,
};
use crate::services::adb_service::AdbService;
use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};

const SCREENSHOT_TIMEOUT_MS: u64 = 15_000;
const PNG_MAGIC: [u8; 8] = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];
static SCREENSHOT_COUNTER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(100);

pub struct CapturesService;

impl CapturesService {
    /// Takes a lossless native screenshot of the selected Android device.
    pub async fn take_screenshot(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        device_model: Option<String>,
    ) -> Result<MediaCaptureItem, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let seq = SCREENSHOT_COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let file_name = format!("Raven_Screenshot_{}_{}.png", now_ms, seq);
        let dest_dir = GalleryStore::get_captures_dir();
        let target_path = dest_dir.join(&file_name);

        let mut png_bytes: Vec<u8> = Vec::new();

        // 1. Primary method: `exec-out screencap -p` (fastest, zero remote disk writes)
        let exec_args = ["-s", serial.as_str(), "exec-out", "screencap", "-p"];
        if let Ok(out) = run_adb_command_bytes(&adb_binary, &exec_args, SCREENSHOT_TIMEOUT_MS).await
        {
            if out.exit_code == Some(0)
                && out.stdout.len() > 1024
                && out.stdout.starts_with(&PNG_MAGIC)
            {
                png_bytes = out.stdout;
            }
        }

        // 2. Fallback method: on-device temp capture + adb pull
        if png_bytes.is_empty() {
            let remote_temp = format!("/sdcard/.raven_cap_{}.png", now_ms);
            let cap_args = [
                "-s",
                serial.as_str(),
                "shell",
                "screencap",
                "-p",
                remote_temp.as_str(),
            ];
            let cap_res = run_adb_command(&adb_binary, &cap_args, SCREENSHOT_TIMEOUT_MS).await?;
            if cap_res.exit_code != Some(0) {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Android no pudo capturar la pantalla del dispositivo.",
                    Some(cap_res.stderr),
                ));
            }

            let target_path_str = target_path.to_string_lossy().to_string();
            let pull_args = [
                "-s",
                serial.as_str(),
                "pull",
                remote_temp.as_str(),
                target_path_str.as_str(),
            ];
            let pull_res = run_adb_command(&adb_binary, &pull_args, SCREENSHOT_TIMEOUT_MS).await;

            // Always clean up remote temp
            let rm_args = [
                "-s",
                serial.as_str(),
                "shell",
                "rm",
                "-f",
                remote_temp.as_str(),
            ];
            let _ = run_adb_command(&adb_binary, &rm_args, 5_000).await;

            if let Ok(pull_out) = pull_res {
                if pull_out.exit_code == Some(0) && target_path.is_file() {
                    if let Ok(read) = fs::read(&target_path) {
                        png_bytes = read;
                    }
                }
            }
        } else {
            // Write direct bytes to file
            if let Err(e) = fs::write(&target_path, &png_bytes) {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No se pudo guardar la captura de pantalla en el disco local.",
                    Some(e.to_string()),
                ));
            }
        }

        if png_bytes.is_empty() || !target_path.is_file() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "La captura de pantalla falló al transferir o verificar la imagen.",
                None,
            ));
        }

        // Parse PNG dimensions from IHDR chunk
        let (width, height) = parse_png_dimensions(&png_bytes);
        let size_bytes = png_bytes.len() as u64;

        // Generate preview data url (up to 4MB)
        let b64 = format!("data:image/png;base64,{}", simple_base64_encode(&png_bytes));
        let created_at = format_epoch_date(now_ms);

        let item = MediaCaptureItem {
            id: format!("cap_{}", now_ms),
            kind: MediaCaptureKind::Screenshot,
            file_name,
            file_path: target_path.to_string_lossy().to_string(),
            preview_data_url: Some(b64),
            created_at,
            created_at_epoch_ms: now_ms,
            width,
            height,
            size_bytes,
            duration_seconds: None,
            device_serial: Some(serial.clone()),
            device_model: device_model.clone(),
        };

        GalleryStore::save_item(item.clone());

        ActivityLogger::log(
            "screenshot",
            "Captura de pantalla guardada",
            format!(
                "{} ({} x {})",
                item.file_name,
                width.unwrap_or(0),
                height.unwrap_or(0)
            ),
            Some(serial),
            "success",
        );

        Ok(item)
    }
}

fn parse_png_dimensions(bytes: &[u8]) -> (Option<u32>, Option<u32>) {
    if bytes.len() >= 24 && bytes.starts_with(&PNG_MAGIC) {
        let w = u32::from_be_bytes([bytes[16], bytes[17], bytes[18], bytes[19]]);
        let h = u32::from_be_bytes([bytes[20], bytes[21], bytes[22], bytes[23]]);
        (Some(w), Some(h))
    } else {
        (None, None)
    }
}

fn simple_base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() * 4) / 3 + 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = chunk.get(1).copied().unwrap_or(0) as usize;
        let b2 = chunk.get(2).copied().unwrap_or(0) as usize;

        let n = (b0 << 16) | (b1 << 8) | b2;

        out.push(TABLE[(n >> 18) & 63] as char);
        out.push(TABLE[(n >> 12) & 63] as char);

        if chunk.len() > 1 {
            out.push(TABLE[(n >> 6) & 63] as char);
        } else {
            out.push('=');
        }

        if chunk.len() > 2 {
            out.push(TABLE[n & 63] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn format_epoch_date(epoch_ms: u64) -> String {
    let secs = epoch_ms / 1000;
    let days = secs / 86400;
    let rem_secs = secs % 86400;
    let hours = rem_secs / 3600;
    let minutes = (rem_secs % 3600) / 60;
    let seconds = rem_secs % 60;

    let (year, month, day) = days_to_ymd_helper(days);
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        year, month, day, hours, minutes, seconds
    )
}

fn days_to_ymd_helper(days: u64) -> (u64, u64, u64) {
    let mut d = days;
    let mut y = 1970;
    loop {
        let leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
        let days_in_year = if leap { 366 } else { 365 };
        if d >= days_in_year {
            d -= days_in_year;
            y += 1;
        } else {
            break;
        }
    }
    let leap = (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0);
    let mut m = 1;
    let days_in_months = [
        31,
        if leap { 29 } else { 28 },
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];
    for &dim in &days_in_months {
        if d >= dim {
            d -= dim;
            m += 1;
        } else {
            break;
        }
    }
    (y, m, d + 1)
}
