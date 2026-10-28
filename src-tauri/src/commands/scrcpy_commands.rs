use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::State;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::scrcpy::server_manager::ScrcpySessionConfig;
use crate::scrcpy::session_manager::{ScrcpySessionSnapshot, ViewerInputPayload};
use crate::services::adb_parser::AdbDeviceState;
use crate::services::adb_service::AdbService;
use crate::state::app_state::AppState;

/// Starts a native `scrcpy-server` v5.0.1 streaming and control session for the selected device,
/// streaming binary H.264 frames and session state snapshots over `on_stream`.
#[tauri::command]
pub async fn start_scrcpy_session(
    state: State<'_, AppState>,
    serial: Option<String>,
    config: Option<ScrcpySessionConfig>,
    on_stream: Channel<InvokeResponseBody>,
) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
    let (custom_adb_path, custom_server_path, resolved_serial) = {
        let guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado de la aplicación.",
                None,
            )
        })?;
        let target = serial
            .filter(|s| !s.trim().is_empty())
            .or_else(|| guard.active_device_serial.clone());
        (
            guard.custom_adb_path.clone(),
            guard.custom_scrcpy_server_path.clone(),
            target,
        )
    };

    let Some(target_serial) = resolved_serial else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotSelected,
            "Selecciona un dispositivo Android antes de iniciar la transmisión de pantalla.",
            None,
        ));
    };

    // Validate that the target device is currently connected and authorized (`device`)
    let connected_devices = AdbService::list_devices(custom_adb_path.as_deref()).await?;
    let Some(device_item) = connected_devices
        .into_iter()
        .find(|d| d.serial == target_serial)
    else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotFound,
            format!("El dispositivo '{target_serial}' no se encuentra conectado."),
            None,
        ));
    };

    if device_item.state != AdbDeviceState::Device {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceUnauthorized,
            "El dispositivo seleccionado no está autorizado o se encuentra fuera de línea.",
            Some(format!("Estado actual reportado por ADB: {:?}", device_item.state)),
        ));
    }

    state
        .scrcpy_manager
        .start_session(
            &target_serial,
            config.unwrap_or_default(),
            custom_adb_path.as_deref(),
            custom_server_path.as_deref(),
            on_stream,
        )
        .await
}

/// Stops the active `scrcpy-server` session, cancels streaming tasks, and cleans up the ADB tunnel.
#[tauri::command]
pub async fn stop_scrcpy_session(
    state: State<'_, AppState>,
) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
    Ok(state.scrcpy_manager.stop_session().await)
}

/// Returns the current snapshot of the `scrcpy-server` session.
#[tauri::command]
pub async fn get_scrcpy_session_status(
    state: State<'_, AppState>,
) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
    Ok(state.scrcpy_manager.get_snapshot())
}

/// Dispatches an interactive pointer, wheel, keyboard, or hardware-key input event to the active `scrcpy-server` session.
#[tauri::command]
pub async fn send_scrcpy_control(
    state: State<'_, AppState>,
    input: ViewerInputPayload,
) -> Result<(), AdbServiceError> {
    state.scrcpy_manager.send_viewer_input(input).await
}
