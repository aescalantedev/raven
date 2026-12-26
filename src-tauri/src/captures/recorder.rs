use crate::activity::logger::ActivityLogger;
use crate::captures::gallery_store::GalleryStore;
use crate::captures::models::{
    MediaCaptureItem, MediaCaptureKind, RecordingStatus, StartRecordingOptions,
};
use crate::process::external_runner::{AdbErrorCode, AdbServiceError, run_adb_command};
use crate::services::adb_service::AdbService;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

struct ActiveRecordingSession {
    start_time_ms: u64,
    remote_path: String,
    local_target_path: PathBuf,
    file_name: String,
    device_serial: String,
    device_model: Option<String>,
}

static ACTIVE_SESSION: Mutex<Option<ActiveRecordingSession>> = Mutex::new(None);
static RECORDER_COUNTER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(100);

pub struct ScreenRecorder;

impl ScreenRecorder {
    /// Starts hardware screen recording on the selected Android device.
    pub async fn start_recording(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        device_model: Option<String>,
        options: Option<StartRecordingOptions>,
    ) -> Result<RecordingStatus, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        {
            let guard = ACTIVE_SESSION.lock().map_err(|_| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No se pudo verificar el estado de grabación.",
                    None,
                )
            })?;
            if guard.is_some() {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Ya existe una grabación en curso para el dispositivo.",
                    None,
                ));
            }
        }

        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let seq = RECORDER_COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let file_name = format!("Raven_Recording_{}_{}.mp4", now_ms, seq);
        let dest_dir = GalleryStore::get_recordings_dir();
        let local_target_path = dest_dir.join(&file_name);
        let remote_path = format!("/sdcard/.raven_rec_{}.mp4", now_ms);

        let time_limit = options
            .as_ref()
            .and_then(|o| o.time_limit_seconds)
            .unwrap_or(1800) // Default 30 minutes
            .clamp(1, 1800);

        let bit_rate = options
            .as_ref()
            .and_then(|o| o.bit_rate_bps)
            .unwrap_or(8_000_000); // 8 Mbps

        // Build screenrecord command line with owned strings
        let limit_str = time_limit.to_string();
        let rate_str = bit_rate.to_string();

        let mut cmd_args: Vec<String> = vec![
            "-s".to_string(),
            serial.clone(),
            "shell".to_string(),
            "screenrecord".to_string(),
            "--time-limit".to_string(),
            limit_str,
            "--bit-rate".to_string(),
            rate_str,
        ];

        if let Some(opts) = &options {
            if let (Some(w), Some(h)) = (opts.max_width, opts.max_height) {
                cmd_args.push("--size".to_string());
                cmd_args.push(format!("{w}x{h}"));
            }
        }

        cmd_args.push(remote_path.clone());

        // Spawn async command that will continue recording on device
        let binary_path = adb_binary.clone();

        tokio::spawn(async move {
            let ref_args: Vec<&str> = cmd_args.iter().map(|s| s.as_str()).collect();
            let _ = run_adb_command(&binary_path, &ref_args, (time_limit as u64 + 10) * 1000).await;
        });

        // Small wait to ensure process starts on Android
        tokio::time::sleep(Duration::from_millis(400)).await;

        let session = ActiveRecordingSession {
            start_time_ms: now_ms,
            remote_path: remote_path.clone(),
            local_target_path,
            file_name: file_name.clone(),
            device_serial: serial.clone(),
            device_model: device_model.clone(),
        };

        {
            let mut guard = ACTIVE_SESSION.lock().map_err(|_| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No se pudo registrar la sesión de grabación.",
                    None,
                )
            })?;
            *guard = Some(session);
        }

        ActivityLogger::log(
            "screen_recording",
            "Grabación de pantalla iniciada",
            format!("Archivo destino: {file_name}"),
            Some(serial.clone()),
            "success",
        );

        Ok(RecordingStatus {
            is_recording: true,
            start_time_epoch_ms: Some(now_ms),
            elapsed_seconds: 0,
            output_file_name: Some(file_name),
            device_serial: Some(serial),
            error_message: None,
        })
    }

    /// Stops the active recording, retrieves the valid MP4 container, and saves it in the gallery.
    pub async fn stop_recording(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<MediaCaptureItem, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let session = {
            let mut guard = ACTIVE_SESSION.lock().map_err(|_| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No se pudo acceder a la sesión de grabación activa.",
                    None,
                )
            })?;
            guard.take()
        };

        let session = session.ok_or_else(|| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No hay ninguna grabación activa para detener.",
                None,
            )
        })?;

        // 1. Send SIGINT (2) to screenrecord so it cleanly closes the MP4 container
        let kill_args = [
            "-s",
            serial.as_str(),
            "shell",
            "pkill",
            "-2",
            "-f",
            "screenrecord",
        ];
        let _ = run_adb_command(&adb_binary, &kill_args, 5_000).await;

        // Allow Android MediaCodec to flush and write the `moov` atom cleanly
        tokio::time::sleep(Duration::from_millis(1_200)).await;

        // 2. Pull MP4 from Android device to local destination
        let local_path_str = session.local_target_path.to_string_lossy().to_string();
        let pull_args = [
            "-s",
            serial.as_str(),
            "pull",
            session.remote_path.as_str(),
            local_path_str.as_str(),
        ];
        let pull_out = run_adb_command(&adb_binary, &pull_args, 30_000).await?;

        // 3. Remove remote file from Android
        let rm_args = [
            "-s",
            serial.as_str(),
            "shell",
            "rm",
            "-f",
            session.remote_path.as_str(),
        ];
        let _ = run_adb_command(&adb_binary, &rm_args, 5_000).await;

        if pull_out.exit_code != Some(0) || !session.local_target_path.is_file() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo descargar el archivo de vídeo grabado desde el dispositivo.",
                Some(pull_out.stderr),
            ));
        }

        let size_bytes = fs::metadata(&session.local_target_path)
            .map(|m| m.len())
            .unwrap_or(0);

        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let duration_secs = ((now_ms.saturating_sub(session.start_time_ms)) / 1000) as u32;

        let item = MediaCaptureItem {
            id: format!("rec_{}", session.start_time_ms),
            kind: MediaCaptureKind::ScreenRecording,
            file_name: session.file_name.clone(),
            file_path: session.local_target_path.to_string_lossy().to_string(),
            preview_data_url: None,
            created_at: format_epoch_date_rec(session.start_time_ms),
            created_at_epoch_ms: session.start_time_ms,
            width: None,
            height: None,
            size_bytes,
            duration_seconds: Some(duration_secs),
            device_serial: Some(session.device_serial.clone()),
            device_model: session.device_model.clone(),
        };

        GalleryStore::save_item(item.clone());

        ActivityLogger::log(
            "screen_recording",
            "Grabación de pantalla completada",
            format!(
                "{} ({} s, {:.2} MB)",
                item.file_name,
                duration_secs,
                size_bytes as f64 / 1_048_576.0
            ),
            Some(session.device_serial),
            "success",
        );

        Ok(item)
    }

    /// Queries the live recording status and elapsed time.
    pub fn get_recording_status() -> RecordingStatus {
        let guard = ACTIVE_SESSION.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(session) = guard.as_ref() {
            let now_ms = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            let elapsed = ((now_ms.saturating_sub(session.start_time_ms)) / 1000) as u32;

            RecordingStatus {
                is_recording: true,
                start_time_epoch_ms: Some(session.start_time_ms),
                elapsed_seconds: elapsed,
                output_file_name: Some(session.file_name.clone()),
                device_serial: Some(session.device_serial.clone()),
                error_message: None,
            }
        } else {
            RecordingStatus {
                is_recording: false,
                start_time_epoch_ms: None,
                elapsed_seconds: 0,
                output_file_name: None,
                device_serial: None,
                error_message: None,
            }
        }
    }
}

fn format_epoch_date_rec(epoch_ms: u64) -> String {
    let secs = epoch_ms / 1000;
    let days = secs / 86400;
    let rem_secs = secs % 86400;
    let hours = rem_secs / 3600;
    let minutes = (rem_secs % 3600) / 60;
    let seconds = rem_secs % 60;

    let (year, month, day) = days_to_ymd_rec(days);
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        year, month, day, hours, minutes, seconds
    )
}

fn days_to_ymd_rec(days: u64) -> (u64, u64, u64) {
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
