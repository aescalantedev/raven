use crate::camera::config::CameraSessionConfig;
use crate::camera::discovery::{CameraDeviceInfo, CameraDiscovery};
use crate::camera::session_manager::CameraSessionSnapshot;
use crate::captures::models::{MediaCaptureItem, RecordingStatus};
use crate::process::external_runner::{AdbErrorCode, AdbServiceError, resolve_adb_binary};
use crate::scrcpy::server_manager::ScrcpyServerManager;
use crate::state::app_state::AppState;
use tauri::State;
use tauri::ipc::{Channel, InvokeResponseBody};

fn read_registry_paths(
    state: &State<'_, AppState>,
) -> Result<(Option<String>, Option<String>), AdbServiceError> {
    let reg = state.registry.lock().map_err(|_| {
        AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se pudo leer la configuración de ADB/scrcpy.",
            None,
        )
    })?;
    Ok((
        reg.custom_adb_path.clone(),
        reg.custom_scrcpy_server_path.clone(),
    ))
}

fn resolve_target_serial(
    state: &State<'_, AppState>,
    explicit_serial: Option<String>,
) -> Result<String, AdbServiceError> {
    if let Some(s) = explicit_serial {
        let trimmed = s.trim().to_string();
        if !trimmed.is_empty() {
            return Ok(trimmed);
        }
    }

    let reg = state.registry.lock().map_err(|_| {
        AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se pudo acceder al registro de estado de la aplicación.",
            None,
        )
    })?;
    if let Some(ref s) = reg.active_device_serial {
        let trimmed = s.trim().to_string();
        if !trimmed.is_empty() {
            return Ok(trimmed);
        }
    }

    Err(AdbServiceError::new(
        AdbErrorCode::DeviceNotSelected,
        "No hay ningún dispositivo Android seleccionado para la cámara.",
        Some("Selecciona un dispositivo activo en el selector superior.".to_string()),
    ))
}

#[tauri::command]
pub async fn list_device_cameras(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<Vec<CameraDeviceInfo>, AdbServiceError> {
    let target_serial = resolve_target_serial(&state, serial)?;
    let (custom_adb, custom_server) = read_registry_paths(&state)?;

    let (adb_binary, _) = resolve_adb_binary(custom_adb.as_deref())?;
    let server_binary = ScrcpyServerManager::resolve_server_binary(custom_server.as_deref())?;

    CameraDiscovery::list_cameras(&adb_binary, &target_serial, &server_binary).await
}

#[tauri::command]
pub async fn start_camera_session(
    state: State<'_, AppState>,
    channel: Channel<InvokeResponseBody>,
    serial: Option<String>,
    config: Option<CameraSessionConfig>,
) -> Result<CameraSessionSnapshot, AdbServiceError> {
    let target_serial = resolve_target_serial(&state, serial)?;
    let (custom_adb, custom_server) = read_registry_paths(&state)?;

    let cfg = config.unwrap_or_default();
    state
        .camera_manager
        .start_session(
            &target_serial,
            cfg,
            custom_adb.as_deref(),
            custom_server.as_deref(),
            channel,
        )
        .await
}

#[tauri::command]
pub async fn stop_camera_session(
    state: State<'_, AppState>,
    _serial: Option<String>,
) -> Result<CameraSessionSnapshot, AdbServiceError> {
    state.camera_manager.stop_session().await
}

#[tauri::command]
pub async fn get_camera_session_status(
    state: State<'_, AppState>,
) -> Result<CameraSessionSnapshot, AdbServiceError> {
    Ok(state.camera_manager.get_snapshot())
}

#[tauri::command]
pub async fn take_camera_photo(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<MediaCaptureItem, AdbServiceError> {
    let target_serial = resolve_target_serial(&state, serial)?;
    let (custom_adb, _) = read_registry_paths(&state)?;

    state
        .camera_manager
        .take_photo(custom_adb.as_deref(), &target_serial)
        .await
}

#[tauri::command]
pub async fn start_camera_recording(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<RecordingStatus, AdbServiceError> {
    let target_serial = resolve_target_serial(&state, serial)?;
    let (custom_adb, _) = read_registry_paths(&state)?;

    state
        .camera_manager
        .start_recording(custom_adb.as_deref(), &target_serial)
        .await
}

#[tauri::command]
pub async fn stop_camera_recording(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<MediaCaptureItem, AdbServiceError> {
    let target_serial = resolve_target_serial(&state, serial)?;
    let (custom_adb, _) = read_registry_paths(&state)?;

    state
        .camera_manager
        .stop_recording(custom_adb.as_deref(), &target_serial)
        .await
}
