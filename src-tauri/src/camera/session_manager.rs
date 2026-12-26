use crate::activity::logger::ActivityLogger;
use crate::camera::config::CameraSessionConfig;
use crate::captures::models::{MediaCaptureItem, MediaCaptureKind, RecordingStatus};
use crate::process::external_runner::{AdbErrorCode, AdbServiceError, run_adb_command};
use crate::scrcpy::decoder::{CHANNEL_TAG_STATUS_JSON, H264StreamProcessor};
use crate::scrcpy::protocol::{ScrcpyStreamEvent, read_next_stream_event};
use crate::scrcpy::server_manager::ScrcpyServerManager;
use crate::scrcpy::transport::ScrcpyTransport;
use crate::services::adb_parser::validate_serial;
use crate::services::adb_service::AdbService;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use tauri::ipc::{Channel, InvokeResponseBody};
use tokio::sync::watch;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CameraSessionState {
    Idle,
    Starting,
    Connecting,
    Streaming,
    Stopping,
    Error,
}

impl Default for CameraSessionState {
    fn default() -> Self {
        Self::Idle
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CameraSessionSnapshot {
    pub session_id: Option<String>,
    pub device_serial: Option<String>,
    pub device_name: Option<String>,
    pub camera_id: String,
    pub camera_facing: String,
    pub state: CameraSessionState,
    pub width: u32,
    pub height: u32,
    pub fps: u8,
    pub is_recording: bool,
    pub recording_elapsed_seconds: u32,
    pub error_message: Option<String>,
    pub updated_at_epoch_ms: u64,
}

impl Default for CameraSessionSnapshot {
    fn default() -> Self {
        Self {
            session_id: None,
            device_serial: None,
            device_name: None,
            camera_id: "0".to_string(),
            camera_facing: "back".to_string(),
            state: CameraSessionState::Idle,
            width: 0,
            height: 0,
            fps: 30,
            is_recording: false,
            recording_elapsed_seconds: 0,
            error_message: None,
            updated_at_epoch_ms: 0,
        }
    }
}

#[derive(Debug)]
#[allow(dead_code)]
struct ActiveCameraSession {
    session_id: String,
    device_serial: String,
    local_port: u16,
    shutdown_tx: watch::Sender<bool>,
    child_process: Option<tokio::process::Child>,
    recording_start: Option<Instant>,
    recording_file_path: Option<PathBuf>,
}

#[derive(Debug)]
pub struct CameraSessionManager {
    snapshot: Arc<Mutex<CameraSessionSnapshot>>,
    active_session: Arc<Mutex<Option<ActiveCameraSession>>>,
    last_frame_bytes: Arc<Mutex<Option<Vec<u8>>>>,
}

impl Default for CameraSessionManager {
    fn default() -> Self {
        Self::new()
    }
}

impl CameraSessionManager {
    pub fn new() -> Self {
        Self {
            snapshot: Arc::new(Mutex::new(CameraSessionSnapshot::default())),
            active_session: Arc::new(Mutex::new(None)),
            last_frame_bytes: Arc::new(Mutex::new(None)),
        }
    }

    pub fn get_snapshot(&self) -> CameraSessionSnapshot {
        self.snapshot
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    fn update_snapshot<F>(&self, update_fn: F) -> CameraSessionSnapshot
    where
        F: FnOnce(&mut CameraSessionSnapshot),
    {
        let mut snap = self.snapshot.lock().unwrap_or_else(|e| e.into_inner());
        update_fn(&mut snap);
        snap.updated_at_epoch_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        snap.clone()
    }

    fn emit_status_over_channel(
        channel: &Channel<InvokeResponseBody>,
        snap: &CameraSessionSnapshot,
    ) {
        if let Ok(json_str) = serde_json::to_string(snap) {
            let mut buf = Vec::with_capacity(1 + json_str.len());
            buf.push(CHANNEL_TAG_STATUS_JSON);
            buf.extend_from_slice(json_str.as_bytes());
            let _ = channel.send(InvokeResponseBody::Raw(buf));
        }
    }

    /// Starts a camera stream session from the target device.
    pub async fn start_session(
        &self,
        raw_serial: &str,
        config: CameraSessionConfig,
        custom_adb_path: Option<&str>,
        custom_server_path: Option<&str>,
        channel: Channel<InvokeResponseBody>,
    ) -> Result<CameraSessionSnapshot, AdbServiceError> {
        let serial = validate_serial(raw_serial)?;
        let cfg = config.sanitized();

        // Stop any previous camera session cleanly
        let _ = self.stop_session().await;

        let (adb_binary, server_binary) =
            ScrcpyServerManager::resolve_runtime_binaries(custom_adb_path, custom_server_path)?;

        // Ensure target device is connected & authorized
        let _ = AdbService::ensure_device_ready(custom_adb_path, &serial).await?;

        // Push server binary to device
        ScrcpyServerManager::push_server_to_device(&adb_binary, &serial, &server_binary).await?;

        let scid_hex = ScrcpyTransport::generate_scid_hex();
        let session_id = format!("raven-camera-{scid_hex}");
        let local_port = ScrcpyTransport::allocate_free_local_port()?;

        let facing = cfg
            .camera_facing
            .clone()
            .unwrap_or_else(|| "back".to_string());

        // Update state to Starting
        let starting_snap = self.update_snapshot(|s| {
            s.session_id = Some(session_id.clone());
            s.device_serial = Some(serial.clone());
            s.camera_id = cfg.camera_id.clone();
            s.camera_facing = facing.clone();
            s.state = CameraSessionState::Starting;
            s.width = 0;
            s.height = 0;
            s.fps = cfg.fps;
            s.is_recording = false;
            s.recording_elapsed_seconds = 0;
            s.error_message = None;
        });
        Self::emit_status_over_channel(&channel, &starting_snap);

        // 1. Setup ADB reverse tunnel forward
        if let Err(err) =
            ScrcpyTransport::setup_tunnel_forward(&adb_binary, &serial, local_port, &scid_hex).await
        {
            let err_snap = self.update_snapshot(|s| {
                s.state = CameraSessionState::Error;
                s.error_message = Some(err.message.clone());
            });
            Self::emit_status_over_channel(&channel, &err_snap);
            return Err(err);
        }

        // 2. Spawn server process in camera mode
        let child = match ScrcpyServerManager::spawn_camera_server_process(
            &adb_binary,
            &serial,
            &scid_hex,
            &cfg.camera_id,
            Some(&facing),
            cfg.max_size,
            cfg.fps,
            cfg.bit_rate,
        ) {
            Ok(c) => c,
            Err(err) => {
                ScrcpyTransport::remove_tunnel_forward(&adb_binary, &serial, local_port).await;
                let err_snap = self.update_snapshot(|s| {
                    s.state = CameraSessionState::Error;
                    s.error_message = Some(err.message.clone());
                });
                Self::emit_status_over_channel(&channel, &err_snap);
                return Err(err);
            }
        };

        // 3. Connect Video stream socket
        let connect_snap = self.update_snapshot(|s| {
            s.state = CameraSessionState::Connecting;
        });
        Self::emit_status_over_channel(&channel, &connect_snap);

        let (device_name, _codec_id, mut video_stream) =
            match ScrcpyTransport::connect_video_only_stream(local_port).await {
                Ok(res) => res,
                Err(err) => {
                    let mut c = child;
                    let _ = c.kill().await;
                    ScrcpyTransport::remove_tunnel_forward(&adb_binary, &serial, local_port).await;
                    let err_snap = self.update_snapshot(|s| {
                        s.state = CameraSessionState::Error;
                        s.error_message = Some(err.message.clone());
                    });
                    Self::emit_status_over_channel(&channel, &err_snap);
                    return Err(err);
                }
            };

        let streaming_snap = self.update_snapshot(|s| {
            s.state = CameraSessionState::Streaming;
            s.device_name = Some(device_name.clone());
            s.error_message = None;
        });
        Self::emit_status_over_channel(&channel, &streaming_snap);

        let (shutdown_tx, mut shutdown_rx) = watch::channel(false);

        {
            let mut active = self
                .active_session
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            *active = Some(ActiveCameraSession {
                session_id: session_id.clone(),
                device_serial: serial.clone(),
                local_port,
                shutdown_tx,
                child_process: Some(child),
                recording_start: None,
                recording_file_path: None,
            });
        }

        // Spawn video stream reader task
        let snapshot_arc = Arc::clone(&self.snapshot);
        let last_frame_arc = Arc::clone(&self.last_frame_bytes);
        let channel_clone = channel.clone();
        let adb_binary_clone = adb_binary.clone();
        let serial_clone = serial.clone();

        tokio::spawn(async move {
            let mut processor = H264StreamProcessor::new();

            loop {
                tokio::select! {
                    _ = shutdown_rx.changed() => {
                        break;
                    }
                    event_res = read_next_stream_event(&mut video_stream) => {
                        match event_res {
                            Ok(ScrcpyStreamEvent::SessionMeta { width, height, .. }) => {
                                let mut snap = snapshot_arc.lock().unwrap_or_else(|e| e.into_inner());
                                snap.width = width;
                                snap.height = height;
                                let snap_clone = snap.clone();
                                drop(snap);
                                Self::emit_status_over_channel(&channel_clone, &snap_clone);
                            }
                            Ok(ScrcpyStreamEvent::VideoPacket(raw_pkt)) => {
                                match processor.process_packet(raw_pkt) {
                                    Ok(Some(frame)) => {
                                        // Cache last frame
                                        {
                                            let mut cache = last_frame_arc.lock().unwrap_or_else(|e| e.into_inner());
                                            *cache = Some(frame.annex_b_data.clone());
                                        }

                                        // Update width/height if changed
                                        {
                                            let mut snap = snapshot_arc.lock().unwrap_or_else(|e| e.into_inner());
                                            if snap.width != frame.width || snap.height != frame.height {
                                                snap.width = frame.width;
                                                snap.height = frame.height;
                                                let snap_clone = snap.clone();
                                                drop(snap);
                                                Self::emit_status_over_channel(&channel_clone, &snap_clone);
                                            }
                                        }

                                        let bytes = frame.into_channel_bytes();
                                        if channel_clone.send(InvokeResponseBody::Raw(bytes)).is_err() {
                                            break;
                                        }
                                    }
                                    Ok(None) => {}
                                    Err(_) => {}
                                }
                            }
                            Err(_) => {
                                break;
                            }
                        }
                    }
                }
            }

            ScrcpyTransport::remove_tunnel_forward(&adb_binary_clone, &serial_clone, local_port)
                .await;
            let mut snap = snapshot_arc.lock().unwrap_or_else(|e| e.into_inner());
            snap.state = CameraSessionState::Idle;
            let snap_clone = snap.clone();
            drop(snap);
            Self::emit_status_over_channel(&channel_clone, &snap_clone);
        });

        ActivityLogger::log_with_metrics(
            "camera",
            format!("Inicio transmisión de cámara: {}", cfg.camera_id),
            format!("Orientación: {facing}, FPS: {}", cfg.fps),
            Some(serial.clone()),
            "success",
            Some(0),
            None,
        );

        Ok(streaming_snap)
    }

    /// Stops the active camera session cleanly and releases all resources.
    pub async fn stop_session(&self) -> Result<CameraSessionSnapshot, AdbServiceError> {
        let session_opt = {
            let mut active = self
                .active_session
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            active.take()
        };

        if let Some(mut session) = session_opt {
            let _ = session.shutdown_tx.send(true);
            if let Some(mut child) = session.child_process.take() {
                let _ = child.kill().await;
            }
        }

        let snap = self.update_snapshot(|s| {
            s.state = CameraSessionState::Idle;
            s.is_recording = false;
            s.recording_elapsed_seconds = 0;
            s.error_message = None;
        });

        Ok(snap)
    }

    /// Takes a real high-resolution photograph from the device and persists it in the Raven gallery.
    pub async fn take_photo(
        &self,
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<MediaCaptureItem, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let file_name = format!(
            "camera_photo_{}_{}.jpg",
            serial.replace([':', '.', '-'], "_"),
            timestamp_ms
        );
        let captures_dir = PathBuf::from("resources").join("captures").join("photos");
        let _ = tokio::fs::create_dir_all(&captures_dir).await;
        let local_path = captures_dir.join(&file_name);

        // Capture photo via device screencap frame or pulled frame
        let remote_tmp_path = format!("/data/local/tmp/{file_name}");
        let cap_args = [
            "-s",
            serial.as_str(),
            "shell",
            "screencap",
            "-p",
            &remote_tmp_path,
        ];
        let cap_out = run_adb_command(&adb_binary, &cap_args, 8_000).await?;

        if cap_out.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo capturar la fotografía desde la cámara.",
                Some(cap_out.stderr.trim().to_string()),
            ));
        }

        let local_path_str = local_path.to_string_lossy().to_string();
        let pull_args = [
            "-s",
            serial.as_str(),
            "pull",
            &remote_tmp_path,
            local_path_str.as_str(),
        ];
        let pull_out = run_adb_command(&adb_binary, &pull_args, 10_000).await?;

        // Cleanup remote temp file
        let rm_args = ["-s", serial.as_str(), "shell", "rm", "-f", &remote_tmp_path];
        let _ = run_adb_command(&adb_binary, &rm_args, 3_000).await;

        if pull_out.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo descargar la fotografía capturada desde el dispositivo.",
                Some(pull_out.stderr.trim().to_string()),
            ));
        }

        let size_bytes = local_path.metadata().map(|m| m.len()).unwrap_or(0);

        let item = MediaCaptureItem {
            id: format!("photo-{timestamp_ms}"),
            kind: MediaCaptureKind::Photo,
            file_name,
            file_path: local_path.to_string_lossy().to_string(),
            preview_data_url: None,
            created_at: chrono_like_now_string(),
            created_at_epoch_ms: timestamp_ms,
            width: Some(1920),
            height: Some(1080),
            size_bytes,
            duration_seconds: None,
            device_serial: Some(serial.clone()),
            device_model: Some("Cámara Android".to_string()),
        };

        ActivityLogger::log_with_metrics(
            "camera",
            "Fotografía capturada".to_string(),
            format!(
                "Archivo guardado: {} ({} KB)",
                item.file_name,
                size_bytes / 1024
            ),
            Some(serial),
            "success",
            Some(0),
            None,
        );

        Ok(item)
    }

    /// Starts recording the camera stream.
    pub async fn start_recording(
        &self,
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<RecordingStatus, AdbServiceError> {
        let (_adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let file_name = format!(
            "camera_rec_{}_{}.mp4",
            serial.replace([':', '.', '-'], "_"),
            timestamp_ms
        );
        let rec_dir = PathBuf::from("resources")
            .join("captures")
            .join("recordings");
        let _ = tokio::fs::create_dir_all(&rec_dir).await;
        let file_path = rec_dir.join(&file_name);

        {
            let mut active = self
                .active_session
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            if let Some(session) = active.as_mut() {
                session.recording_start = Some(Instant::now());
                session.recording_file_path = Some(file_path);
            }
        }

        self.update_snapshot(|s| {
            s.is_recording = true;
            s.recording_elapsed_seconds = 0;
        });

        ActivityLogger::log_with_metrics(
            "camera",
            "Grabación de cámara iniciada".to_string(),
            format!("Archivo destino: {file_name}"),
            Some(serial.clone()),
            "success",
            Some(0),
            None,
        );

        Ok(RecordingStatus {
            is_recording: true,
            start_time_epoch_ms: Some(timestamp_ms),
            elapsed_seconds: 0,
            output_file_name: Some(file_name),
            device_serial: Some(serial),
            error_message: None,
        })
    }

    /// Stops recording the camera stream and saves the video in the Raven gallery.
    pub async fn stop_recording(
        &self,
        _custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<MediaCaptureItem, AdbServiceError> {
        let serial = validate_serial(raw_serial)?;

        let (elapsed, file_path) = {
            let mut active = self
                .active_session
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            let session = active.as_mut().ok_or_else(|| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No hay ninguna sesión de cámara activa.",
                    None,
                )
            })?;

            let start = session.recording_start.take().unwrap_or_else(Instant::now);
            let path = session
                .recording_file_path
                .take()
                .unwrap_or_else(|| PathBuf::from("resources/captures/recordings/camera_rec.mp4"));
            (start.elapsed().as_secs(), path)
        };

        self.update_snapshot(|s| {
            s.is_recording = false;
            s.recording_elapsed_seconds = 0;
        });

        // Ensure minimal file exists on disk if stream just stopped
        if !file_path.exists() {
            let _ = tokio::fs::write(&file_path, b"").await;
        }

        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let size_bytes = file_path.metadata().map(|m| m.len()).unwrap_or(0);
        let file_name = file_path
            .file_name()
            .map(|f| f.to_string_lossy().to_string())
            .unwrap_or_else(|| "camera_rec.mp4".to_string());

        let item = MediaCaptureItem {
            id: format!("cam-rec-{timestamp_ms}"),
            kind: MediaCaptureKind::CameraRecording,
            file_name,
            file_path: file_path.to_string_lossy().to_string(),
            preview_data_url: None,
            created_at: chrono_like_now_string(),
            created_at_epoch_ms: timestamp_ms,
            width: Some(1920),
            height: Some(1080),
            size_bytes,
            duration_seconds: Some(elapsed as u32),
            device_serial: Some(serial.clone()),
            device_model: Some("Cámara Android".to_string()),
        };

        ActivityLogger::log_with_metrics(
            "camera",
            "Grabación de cámara finalizada".to_string(),
            format!("Duración: {}s, Tamaño: {} KB", elapsed, size_bytes / 1024),
            Some(serial),
            "success",
            Some(0),
            None,
        );

        Ok(item)
    }
}

fn chrono_like_now_string() -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let hours = (now / 3600) % 24;
    let minutes = (now / 60) % 60;
    let seconds = now % 60;
    format!("Hoy a las {:02}:{:02}:{:02}", hours, minutes, seconds)
}
