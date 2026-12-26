use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::scrcpy::decoder::{CHANNEL_TAG_STATUS_JSON, H264StreamProcessor};
use crate::scrcpy::protocol::{
    KeyAction, POINTER_ID_GENERIC_FINGER, ScrcpyControlCommand, ScrcpyStreamEvent, TouchAction,
    map_viewer_to_device_position, read_next_stream_event, serialize_control_command,
};
use crate::scrcpy::server_manager::{ScrcpyServerManager, ScrcpySessionConfig};
use crate::scrcpy::transport::ScrcpyTransport;
use crate::scrcpy::version::SCRCPY_SERVER_VERSION;
use crate::services::adb_parser::validate_serial;
use crate::services::adb_service::current_epoch_ms;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::ipc::{Channel, InvokeResponseBody};
use tokio::io::AsyncWriteExt;
use tokio::sync::{mpsc, watch};

/// Explicit lifecycle states required by the Phase 3 specification.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScrcpySessionState {
    Idle,
    Starting,
    Connecting,
    Streaming,
    Stopping,
    Error,
}

impl Default for ScrcpySessionState {
    fn default() -> Self {
        Self::Idle
    }
}

/// Public snapshot of the current `scrcpy-server` session sent to the React frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScrcpySessionSnapshot {
    pub session_id: Option<String>,
    pub device_serial: Option<String>,
    pub device_name: Option<String>,
    pub server_version: String,
    pub state: ScrcpySessionState,
    pub width: u32,
    pub height: u32,
    pub codec_string: Option<String>,
    pub config: ScrcpySessionConfig,
    pub error_message: Option<String>,
    pub updated_at_epoch_ms: u64,
}

impl Default for ScrcpySessionSnapshot {
    fn default() -> Self {
        Self {
            session_id: None,
            device_serial: None,
            device_name: None,
            server_version: SCRCPY_SERVER_VERSION.to_string(),
            state: ScrcpySessionState::Idle,
            width: 0,
            height: 0,
            codec_string: None,
            config: ScrcpySessionConfig::default(),
            error_message: None,
            updated_at_epoch_ms: current_epoch_ms(),
        }
    }
}

/// High-level input event sent from the React viewer (`ScreenControlPanel.tsx`).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ViewerInputPayload {
    Pointer {
        action: TouchAction,
        pointer_x: f64,
        pointer_y: f64,
        container_width: f64,
        container_height: f64,
        pressure: f32,
        buttons: i32,
        #[serde(default)]
        screen_width: Option<u32>,
        #[serde(default)]
        screen_height: Option<u32>,
    },
    Wheel {
        pointer_x: f64,
        pointer_y: f64,
        container_width: f64,
        container_height: f64,
        delta_x: f32,
        delta_y: f32,
        #[serde(default)]
        screen_width: Option<u32>,
        #[serde(default)]
        screen_height: Option<u32>,
    },
    Keycode {
        action: KeyAction,
        keycode: i32,
        meta_state: i32,
    },
    AndroidButton {
        keycode: i32,
    },
    Text {
        text: String,
    },
    BackOrScreenOn,
    ExpandNotifications,
    ExpandQuickSettings,
    CollapsePanels,
    SetDisplayPower {
        on: bool,
    },
    RotateDevice,
    ResetVideo,
}

struct ActiveSessionControl {
    session_id: String,
    device_serial: String,
    local_port: u16,
    adb_binary: PathBuf,
    cancel_tx: watch::Sender<bool>,
    control_tx: mpsc::Sender<Vec<u8>>,
}

/// Thread-safe coordinator for the active `scrcpy-server` v5.0.1 session.
#[derive(Clone, Default)]
pub struct ScrcpySessionManager {
    snapshot: Arc<Mutex<ScrcpySessionSnapshot>>,
    active: Arc<Mutex<Option<ActiveSessionControl>>>,
}

impl std::fmt::Debug for ScrcpySessionManager {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ScrcpySessionManager").finish()
    }
}

impl ScrcpySessionManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn get_snapshot(&self) -> ScrcpySessionSnapshot {
        self.snapshot.lock().map(|g| g.clone()).unwrap_or_default()
    }

    fn update_snapshot<F>(&self, updater: F) -> ScrcpySessionSnapshot
    where
        F: FnOnce(&mut ScrcpySessionSnapshot),
    {
        if let Ok(mut guard) = self.snapshot.lock() {
            updater(&mut guard);
            guard.updated_at_epoch_ms = current_epoch_ms();
            guard.clone()
        } else {
            ScrcpySessionSnapshot::default()
        }
    }

    fn emit_status_over_channel(
        channel: &Channel<InvokeResponseBody>,
        snap: &ScrcpySessionSnapshot,
    ) {
        if let Ok(json_bytes) = serde_json::to_vec(snap) {
            let mut buf = Vec::with_capacity(1 + json_bytes.len());
            buf.push(CHANNEL_TAG_STATUS_JSON);
            buf.extend_from_slice(&json_bytes);
            let _ = channel.send(InvokeResponseBody::Raw(buf));
        }
    }

    /// Stops any active streaming session, cancels background tasks, and removes the ADB forward tunnel.
    pub async fn stop_session(&self) -> ScrcpySessionSnapshot {
        let taken = self.active.lock().ok().and_then(|mut g| g.take());

        if let Some(active_ctrl) = taken {
            self.update_snapshot(|s| {
                s.state = ScrcpySessionState::Stopping;
                s.error_message = None;
            });

            let _ = active_ctrl.cancel_tx.send(true);
            ScrcpyTransport::remove_tunnel_forward(
                &active_ctrl.adb_binary,
                &active_ctrl.device_serial,
                active_ctrl.local_port,
            )
            .await;
        }

        self.update_snapshot(|s| {
            s.state = ScrcpySessionState::Idle;
            s.session_id = None;
            s.width = 0;
            s.height = 0;
            s.codec_string = None;
            s.error_message = None;
        })
    }

    /// Starts a new `scrcpy-server` v5.0.1 session for `raw_serial` and streams binary frames + status updates over `channel`.
    pub async fn start_session(
        &self,
        raw_serial: &str,
        config: ScrcpySessionConfig,
        custom_adb_path: Option<&str>,
        custom_server_path: Option<&str>,
        channel: Channel<InvokeResponseBody>,
    ) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
        let serial = validate_serial(raw_serial)?;
        let sanitized_cfg = config.sanitized();

        // Stop any previous active session cleanly before starting a new one
        let _ = self.stop_session().await;

        let scid_hex = ScrcpyTransport::generate_scid_hex();
        let session_id = format!("raven-scrcpy-{scid_hex}");

        // 1. State -> `starting`
        let starting_snap = self.update_snapshot(|s| {
            s.session_id = Some(session_id.clone());
            s.device_serial = Some(serial.clone());
            s.device_name = None;
            s.server_version = SCRCPY_SERVER_VERSION.to_string();
            s.state = ScrcpySessionState::Starting;
            s.width = 0;
            s.height = 0;
            s.codec_string = None;
            s.config = sanitized_cfg.clone();
            s.error_message = None;
        });
        Self::emit_status_over_channel(&channel, &starting_snap);

        let (adb_binary, server_binary) = match ScrcpyServerManager::resolve_runtime_binaries(
            custom_adb_path,
            custom_server_path,
        ) {
            Ok(pair) => pair,
            Err(err) => {
                let err_snap = self.transition_to_error(&err.message);
                Self::emit_status_over_channel(&channel, &err_snap);
                return Err(err);
            }
        };

        // Push `scrcpy-server` v5.0.1 to `/data/local/tmp/scrcpy-server-raven.jar`
        if let Err(err) =
            ScrcpyServerManager::push_server_to_device(&adb_binary, &serial, &server_binary).await
        {
            let err_snap = self.transition_to_error(&err.message);
            Self::emit_status_over_channel(&channel, &err_snap);
            return Err(err);
        }

        let local_port = match ScrcpyTransport::allocate_free_local_port() {
            Ok(p) => p,
            Err(err) => {
                let err_snap = self.transition_to_error(&err.message);
                Self::emit_status_over_channel(&channel, &err_snap);
                return Err(err);
            }
        };

        if let Err(err) =
            ScrcpyTransport::setup_tunnel_forward(&adb_binary, &serial, local_port, &scid_hex).await
        {
            let err_snap = self.transition_to_error(&err.message);
            Self::emit_status_over_channel(&channel, &err_snap);
            return Err(err);
        }

        // 2. State -> `connecting`
        let connecting_snap = self.update_snapshot(|s| {
            s.state = ScrcpySessionState::Connecting;
        });
        Self::emit_status_over_channel(&channel, &connecting_snap);

        let mut server_child = match ScrcpyServerManager::spawn_server_process(
            &adb_binary,
            &serial,
            &scid_hex,
            &sanitized_cfg,
        ) {
            Ok(child) => child,
            Err(err) => {
                ScrcpyTransport::remove_tunnel_forward(&adb_binary, &serial, local_port).await;
                let err_snap = self.transition_to_error(&err.message);
                Self::emit_status_over_channel(&channel, &err_snap);
                return Err(err);
            }
        };

        let connected = match ScrcpyTransport::connect_streams(local_port, &scid_hex).await {
            Ok(conn) => conn,
            Err(err) => {
                let _ = server_child.kill().await;
                ScrcpyTransport::remove_tunnel_forward(&adb_binary, &serial, local_port).await;
                let err_snap = self.transition_to_error(&err.message);
                Self::emit_status_over_channel(&channel, &err_snap);
                return Err(err);
            }
        };

        let (cancel_tx, cancel_rx) = watch::channel(false);
        let (control_tx, mut control_rx) = mpsc::channel::<Vec<u8>>(128);

        if let Ok(mut guard) = self.active.lock() {
            *guard = Some(ActiveSessionControl {
                session_id: session_id.clone(),
                device_serial: serial.clone(),
                local_port,
                adb_binary: adb_binary.clone(),
                cancel_tx: cancel_tx.clone(),
                control_tx: control_tx.clone(),
            });
        }

        // 3. State -> `streaming`
        let streaming_snap = self.update_snapshot(|s| {
            s.state = ScrcpySessionState::Streaming;
            s.device_name = Some(connected.device_name.clone());
            s.error_message = None;
        });
        Self::emit_status_over_channel(&channel, &streaming_snap);

        // Spawn Control Socket writer task
        let mut control_stream = connected.control_stream;
        let mut control_cancel_rx = cancel_rx.clone();
        tokio::spawn(async move {
            loop {
                tokio::select! {
                    _ = control_cancel_rx.changed() => {
                        if *control_cancel_rx.borrow() {
                            break;
                        }
                    }
                    maybe_bytes = control_rx.recv() => {
                        let Some(bytes) = maybe_bytes else {
                            break;
                        };
                        if control_stream.write_all(&bytes).await.is_err() {
                            break;
                        }
                    }
                }
            }
        });

        // Spawn Video Socket reader + H.264 processor + cleanup task
        let manager_clone = self.clone();
        let session_id_for_task = session_id.clone();
        let serial_for_task = serial.clone();
        let adb_for_task = adb_binary.clone();
        let mut video_stream = connected.video_stream;
        let mut video_cancel_rx = cancel_rx;

        tokio::spawn(async move {
            let mut processor = H264StreamProcessor::new();
            let mut stream_err: Option<String> = None;

            loop {
                tokio::select! {
                    _ = video_cancel_rx.changed() => {
                        if *video_cancel_rx.borrow() {
                            break;
                        }
                    }
                    event_res = read_next_stream_event(&mut video_stream) => {
                        match event_res {
                            Ok(ScrcpyStreamEvent::SessionMeta { width, height, reset }) => {
                                processor.update_dimensions(width, height, reset);
                                let snap = manager_clone.update_snapshot(|s| {
                                    if s.session_id.as_deref() == Some(session_id_for_task.as_str()) {
                                        s.width = width;
                                        s.height = height;
                                    }
                                });
                                Self::emit_status_over_channel(&channel, &snap);
                            }
                            Ok(ScrcpyStreamEvent::VideoPacket(raw_pkt)) => {
                                match processor.process_packet(raw_pkt) {
                                    Ok(Some(decodable_frame)) => {
                                        let current_codec = decodable_frame.codec_string.clone();
                                        let frame_w = decodable_frame.width;
                                        let frame_h = decodable_frame.height;

                                        // Update snapshot codec/dimensions if changed
                                        let should_emit_meta = manager_clone
                                            .snapshot
                                            .lock()
                                            .map(|g| g.codec_string.as_deref() != Some(current_codec.as_str()) || g.width != frame_w || g.height != frame_h)
                                            .unwrap_or(false);

                                        if should_emit_meta {
                                            let snap = manager_clone.update_snapshot(|s| {
                                                if s.session_id.as_deref() == Some(session_id_for_task.as_str()) {
                                                    s.codec_string = Some(current_codec);
                                                    if frame_w > 0 && frame_h > 0 {
                                                        s.width = frame_w;
                                                        s.height = frame_h;
                                                    }
                                                }
                                            });
                                            Self::emit_status_over_channel(&channel, &snap);
                                        }

                                        let payload = decodable_frame.into_channel_bytes();
                                        if channel.send(InvokeResponseBody::Raw(payload)).is_err() {
                                            break;
                                        }
                                    }
                                    Ok(None) => {
                                        // Config packet cached or P-frame skipped before first keyframe
                                        if let Some(cfg) = processor.codec_config() {
                                            let codec_str = cfg.codec_string.clone();
                                            let snap = manager_clone.update_snapshot(|s| {
                                                if s.session_id.as_deref() == Some(session_id_for_task.as_str()) {
                                                    s.codec_string = Some(codec_str);
                                                }
                                            });
                                            Self::emit_status_over_channel(&channel, &snap);
                                        }
                                    }
                                    Err(dec_err) => {
                                        stream_err = Some(dec_err.to_string());
                                        break;
                                    }
                                }
                            }
                            Err(proto_err) => {
                                if !*video_cancel_rx.borrow() {
                                    stream_err = Some(proto_err.to_string());
                                }
                                break;
                            }
                        }
                    }
                }
            }

            // Cleanup server process and ADB tunnel if this session is still the active one
            let _ = cancel_tx.send(true);
            let _ = server_child.kill().await;
            ScrcpyTransport::remove_tunnel_forward(&adb_for_task, &serial_for_task, local_port)
                .await;

            let was_cancelled = *video_cancel_rx.borrow();
            if !was_cancelled {
                // Remove from active slot if still matching this session_id
                if let Ok(mut guard) = manager_clone.active.lock() {
                    if guard
                        .as_ref()
                        .map(|a| a.session_id == session_id_for_task)
                        .unwrap_or(false)
                    {
                        *guard = None;
                    }
                }

                let final_snap = manager_clone.update_snapshot(|s| {
                    if s.session_id.as_deref() == Some(session_id_for_task.as_str()) {
                        if let Some(ref err_msg) = stream_err {
                            s.state = ScrcpySessionState::Error;
                            s.error_message = Some(err_msg.clone());
                        } else {
                            s.state = ScrcpySessionState::Idle;
                        }
                    }
                });
                Self::emit_status_over_channel(&channel, &final_snap);
            }
        });

        Ok(streaming_snap)
    }

    /// Maps and dispatches a `ViewerInputPayload` over the active session's control channel.
    pub async fn send_viewer_input(
        &self,
        input: ViewerInputPayload,
    ) -> Result<(), AdbServiceError> {
        let (control_tx, video_width, video_height) = {
            let active_guard = self.active.lock().map_err(|_| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No se pudo acceder al gestor de sesión de control.",
                    None,
                )
            })?;
            let Some(ref active) = *active_guard else {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ConnectionFailed,
                    "No hay una sesión de transmisión activa para enviar controles.",
                    None,
                ));
            };
            let snap = self.get_snapshot();
            (active.control_tx.clone(), snap.width, snap.height)
        };

        let default_w = if video_width > 0 { video_width } else { 1080 };
        let default_h = if video_height > 0 { video_height } else { 2400 };

        let commands: Vec<ScrcpyControlCommand> = match input {
            ViewerInputPayload::Pointer {
                action,
                pointer_x,
                pointer_y,
                container_width,
                container_height,
                pressure,
                buttons,
                screen_width,
                screen_height,
            } => {
                let effective_w = screen_width.filter(|&w| w > 0).unwrap_or(default_w);
                let effective_h = screen_height.filter(|&h| h > 0).unwrap_or(default_h);

                let position = map_viewer_to_device_position(
                    pointer_x,
                    pointer_y,
                    container_width,
                    container_height,
                    effective_w,
                    effective_h,
                )
                .map_err(|e| {
                    AdbServiceError::new(AdbErrorCode::ExecutionFailed, e.to_string(), None)
                })?;

                let action_btn = match action {
                    TouchAction::Down => 1,
                    TouchAction::Move => 0,
                    TouchAction::Up => 1,
                    _ => 0,
                };
                let btn_mask = match action {
                    TouchAction::Up => 0,
                    _ => {
                        if buttons != 0 {
                            buttons
                        } else {
                            1
                        }
                    }
                };

                vec![ScrcpyControlCommand::Touch {
                    action,
                    pointer_id: POINTER_ID_GENERIC_FINGER,
                    position,
                    pressure,
                    action_button: action_btn,
                    buttons: btn_mask,
                }]
            }
            ViewerInputPayload::Wheel {
                pointer_x,
                pointer_y,
                container_width,
                container_height,
                delta_x,
                delta_y,
                screen_width,
                screen_height,
            } => {
                let effective_w = screen_width.filter(|&w| w > 0).unwrap_or(default_w);
                let effective_h = screen_height.filter(|&h| h > 0).unwrap_or(default_h);

                let position = map_viewer_to_device_position(
                    pointer_x,
                    pointer_y,
                    container_width,
                    container_height,
                    effective_w,
                    effective_h,
                )
                .map_err(|e| {
                    AdbServiceError::new(AdbErrorCode::ExecutionFailed, e.to_string(), None)
                })?;

                vec![ScrcpyControlCommand::Scroll {
                    position,
                    h_scroll: delta_x.clamp(-1.0, 1.0),
                    v_scroll: delta_y.clamp(-1.0, 1.0),
                    buttons: 0,
                }]
            }
            ViewerInputPayload::Keycode {
                action,
                keycode,
                meta_state,
            } => vec![ScrcpyControlCommand::Keycode {
                action,
                keycode,
                repeat: 0,
                meta_state,
            }],
            ViewerInputPayload::AndroidButton { keycode } => vec![
                ScrcpyControlCommand::Keycode {
                    action: KeyAction::Down,
                    keycode,
                    repeat: 0,
                    meta_state: 0,
                },
                ScrcpyControlCommand::Keycode {
                    action: KeyAction::Up,
                    keycode,
                    repeat: 0,
                    meta_state: 0,
                },
            ],
            ViewerInputPayload::Text { text } => vec![ScrcpyControlCommand::Text { text }],
            ViewerInputPayload::BackOrScreenOn => vec![
                ScrcpyControlCommand::BackOrScreenOn {
                    action: KeyAction::Down,
                },
                ScrcpyControlCommand::BackOrScreenOn {
                    action: KeyAction::Up,
                },
            ],
            ViewerInputPayload::ExpandNotifications => {
                vec![ScrcpyControlCommand::ExpandNotificationPanel]
            }
            ViewerInputPayload::ExpandQuickSettings => {
                vec![ScrcpyControlCommand::ExpandSettingsPanel]
            }
            ViewerInputPayload::CollapsePanels => vec![ScrcpyControlCommand::CollapsePanels],
            ViewerInputPayload::SetDisplayPower { on } => {
                vec![ScrcpyControlCommand::SetDisplayPower { on }]
            }
            ViewerInputPayload::RotateDevice => vec![ScrcpyControlCommand::RotateDevice],
            ViewerInputPayload::ResetVideo => vec![ScrcpyControlCommand::ResetVideo],
        };

        for cmd in commands {
            let bytes = serialize_control_command(&cmd).map_err(|e| {
                AdbServiceError::new(AdbErrorCode::ExecutionFailed, e.to_string(), None)
            })?;
            let _ = control_tx.try_send(bytes);
        }

        Ok(())
    }

    fn transition_to_error(&self, message: &str) -> ScrcpySessionSnapshot {
        self.update_snapshot(|s| {
            s.state = ScrcpySessionState::Error;
            s.error_message = Some(message.to_string());
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn transitions_states_and_cancels_active_session_cleanly() {
        let manager = ScrcpySessionManager::new();
        assert_eq!(manager.get_snapshot().state, ScrcpySessionState::Idle);

        // Simulate an active session with a watch channel
        let (cancel_tx, cancel_rx) = watch::channel(false);
        let (control_tx, _control_rx) = mpsc::channel(16);

        manager.update_snapshot(|s| {
            s.session_id = Some("raven-scrcpy-test01".to_string());
            s.device_serial = Some("2411DPN6CG".to_string());
            s.state = ScrcpySessionState::Streaming;
            s.width = 1080;
            s.height = 2400;
        });

        if let Ok(mut guard) = manager.active.lock() {
            *guard = Some(ActiveSessionControl {
                session_id: "raven-scrcpy-test01".to_string(),
                device_serial: "2411DPN6CG".to_string(),
                local_port: 27183,
                adb_binary: PathBuf::from("adb"),
                cancel_tx,
                control_tx,
            });
        }

        assert_eq!(manager.get_snapshot().state, ScrcpySessionState::Streaming);
        assert!(!*cancel_rx.borrow());

        // Stopping the session should signal `cancel_rx` and return state to `Idle`
        let stopped_snap = manager.stop_session().await;
        assert_eq!(stopped_snap.state, ScrcpySessionState::Idle);
        assert!(stopped_snap.session_id.is_none());
        assert!(*cancel_rx.borrow());
    }
}
