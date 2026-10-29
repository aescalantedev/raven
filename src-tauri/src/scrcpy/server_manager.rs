use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::process::{Child, Command};
use crate::process::external_runner::{
    resolve_adb_binary, run_adb_command, AdbErrorCode, AdbServiceError,
};
use crate::scrcpy::version::{
    SCRCPY_DEVICE_SERVER_PATH, SCRCPY_MAIN_CLASS, SCRCPY_SERVER_VERSION,
};
use crate::services::adb_parser::validate_serial;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const ADB_PUSH_SERVER_TIMEOUT_MS: u64 = 12_000;

/// User-configurable video and session parameters for launching `scrcpy-server` v5.0.1.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpySessionConfig {
    /// Maximum video dimension (`0` = native device resolution, or e.g. `1080`, `1440`, `1920`).
    pub max_size: u16,
    /// Target H.264 bitrate in bits per second (e.g. `8_000_000` for 8 Mbps).
    pub video_bit_rate: u32,
    /// Target maximum frame rate (e.g. `60`).
    pub max_fps: u8,
}

impl Default for ScrcpySessionConfig {
    fn default() -> Self {
        Self {
            max_size: 1440,
            video_bit_rate: 8_000_000,
            max_fps: 60,
        }
    }
}

impl ScrcpySessionConfig {
    pub fn sanitized(&self) -> Self {
        Self {
            max_size: if self.max_size == 0 {
                0
            } else {
                self.max_size.clamp(480, 4096) & !7
            },
            video_bit_rate: self.video_bit_rate.clamp(500_000, 64_000_000),
            max_fps: self.max_fps.clamp(15, 120),
        }
    }
}

pub struct ScrcpyServerManager;

impl ScrcpyServerManager {
    /// Resolves the bundled `scrcpy-server` v5.0.1 binary from Tauri resources or compile-time manifest directory.
    pub fn resolve_server_binary(
        custom_server_path: Option<&str>,
    ) -> Result<PathBuf, AdbServiceError> {
        if let Some(raw) = custom_server_path {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                let candidate = PathBuf::from(trimmed);
                if candidate.is_file() {
                    return Ok(candidate);
                }
            }
        }

        let dev_bundled = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("resources")
            .join("scrcpy")
            .join("scrcpy-server");
        if dev_bundled.is_file() {
            return Ok(dev_bundled);
        }

        Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se encontró el archivo interno scrcpy-server (v5.0.1).",
            Some(
                "Verifica la integridad de resources/scrcpy/scrcpy-server en la instalación de Raven."
                    .to_string(),
            ),
        ))
    }

    /// Pushes `scrcpy-server` to `/data/local/tmp/scrcpy-server-raven.jar` on the target device.
    pub async fn push_server_to_device(
        adb_binary: &Path,
        serial: &str,
        server_binary: &Path,
    ) -> Result<(), AdbServiceError> {
        let valid_serial = validate_serial(serial)?;
        let local_server_str = server_binary.to_string_lossy().to_string();

        let push_args = [
            "-s",
            valid_serial.as_str(),
            "push",
            local_server_str.as_str(),
            SCRCPY_DEVICE_SERVER_PATH,
        ];
        let output =
            run_adb_command(adb_binary, &push_args, ADB_PUSH_SERVER_TIMEOUT_MS).await?;

        if output.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo transferir scrcpy-server al dispositivo Android.",
                Some(output.stderr.trim().to_string()),
            ));
        }

        Ok(())
    }

    /// Builds the exact command-line arguments for `adb -s <serial> shell ...` to launch `scrcpy-server` v5.0.1.
    pub fn build_server_shell_args(
        serial: &str,
        scid_hex: &str,
        config: &ScrcpySessionConfig,
    ) -> Vec<String> {
        let cfg = config.sanitized();
        let classpath_env = format!("CLASSPATH={SCRCPY_DEVICE_SERVER_PATH}");
        let scid_arg = format!("scid={scid_hex}");
        let max_size_arg = format!("max_size={}", cfg.max_size);
        let bit_rate_arg = format!("video_bit_rate={}", cfg.video_bit_rate);
        let max_fps_arg = format!("max_fps={}", cfg.max_fps);

        vec![
            "-s".to_string(),
            serial.to_string(),
            "shell".to_string(),
            classpath_env,
            "app_process".to_string(),
            "/".to_string(),
            SCRCPY_MAIN_CLASS.to_string(),
            SCRCPY_SERVER_VERSION.to_string(),
            scid_arg,
            "log_level=info".to_string(),
            "video=true".to_string(),
            "audio=false".to_string(),
            "control=true".to_string(),
            "video_codec=h264".to_string(),
            max_size_arg,
            bit_rate_arg,
            max_fps_arg,
            "tunnel_forward=true".to_string(),
            "send_device_meta=true".to_string(),
            "send_stream_meta=true".to_string(),
            "send_frame_meta=true".to_string(),
            "send_dummy_byte=true".to_string(),
            "cleanup=true".to_string(),
        ]
    }

    /// Builds command-line arguments to launch `scrcpy-server` in camera streaming mode (`video_source=camera`).
    pub fn build_camera_server_shell_args(
        serial: &str,
        scid_hex: &str,
        camera_id: &str,
        camera_facing: Option<&str>,
        max_size: u16,
        fps: u8,
        bit_rate: u32,
    ) -> Vec<String> {
        let classpath_env = format!("CLASSPATH={SCRCPY_DEVICE_SERVER_PATH}");
        let scid_arg = format!("scid={scid_hex}");
        let max_size_arg = format!("max_size={max_size}");
        let bit_rate_arg = format!("video_bit_rate={bit_rate}");
        let max_fps_arg = format!("max_fps={fps}");
        let camera_id_arg = format!("camera_id={camera_id}");

        let mut args = vec![
            "-s".to_string(),
            serial.to_string(),
            "shell".to_string(),
            classpath_env,
            "app_process".to_string(),
            "/".to_string(),
            SCRCPY_MAIN_CLASS.to_string(),
            SCRCPY_SERVER_VERSION.to_string(),
            scid_arg,
            "log_level=info".to_string(),
            "video=true".to_string(),
            "video_source=camera".to_string(),
            camera_id_arg,
            "audio=false".to_string(),
            "control=false".to_string(),
            "video_codec=h264".to_string(),
            max_size_arg,
            bit_rate_arg,
            max_fps_arg,
            "tunnel_forward=true".to_string(),
            "send_device_meta=true".to_string(),
            "send_stream_meta=true".to_string(),
            "send_frame_meta=true".to_string(),
            "send_dummy_byte=true".to_string(),
            "cleanup=true".to_string(),
        ];

        if let Some(facing) = camera_facing {
            let trimmed = facing.trim();
            if !trimmed.is_empty() {
                args.push(format!("camera_facing={trimmed}"));
            }
        }

        args
    }

    /// Spawns the `scrcpy-server` process in camera mode via `adb shell app_process`.
    pub fn spawn_camera_server_process(
        adb_binary: &Path,
        serial: &str,
        scid_hex: &str,
        camera_id: &str,
        camera_facing: Option<&str>,
        max_size: u16,
        fps: u8,
        bit_rate: u32,
    ) -> Result<Child, AdbServiceError> {
        let shell_args = Self::build_camera_server_shell_args(
            serial,
            scid_hex,
            camera_id,
            camera_facing,
            max_size,
            fps,
            bit_rate,
        );

        let mut cmd = Command::new(adb_binary);
        cmd.args(&shell_args);
        cmd.stdin(Stdio::null());
        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::piped());

        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        cmd.spawn().map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo iniciar el proceso scrcpy-server para cámara en Android.",
                Some(e.to_string()),
            )
        })
    }

    /// Spawns the `scrcpy-server` process on Android via `adb shell app_process` and returns the managed `Child`.
    pub fn spawn_server_process(
        adb_binary: &Path,
        serial: &str,
        scid_hex: &str,
        config: &ScrcpySessionConfig,
    ) -> Result<Child, AdbServiceError> {
        let valid_serial = validate_serial(serial)?;
        let args = Self::build_server_shell_args(&valid_serial, scid_hex, config);

        let mut command = Command::new(adb_binary);
        command
            .args(&args)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        if let Some(parent_dir) = adb_binary.parent() {
            if parent_dir.is_dir() {
                command.current_dir(parent_dir);
            }
        }

        #[cfg(target_os = "windows")]
        {
            command.creation_flags(CREATE_NO_WINDOW);
        }

        command.spawn().map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo iniciar el proceso de scrcpy-server a través de ADB.",
                Some(e.to_string()),
            )
        })
    }

    /// Convenience helper to resolve both `adb` and `scrcpy-server` binaries.
    pub fn resolve_runtime_binaries(
        custom_adb_path: Option<&str>,
        custom_server_path: Option<&str>,
    ) -> Result<(PathBuf, PathBuf), AdbServiceError> {
        let (adb_path, _) = resolve_adb_binary(custom_adb_path)?;
        let server_path = Self::resolve_server_binary(custom_server_path)?;
        Ok((adb_path, server_path))
    }
}
