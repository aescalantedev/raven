use tauri::State;
use crate::diagnostics::models::SystemDiagnosticsSnapshot;
use crate::diagnostics::notifications::{fetch_device_notifications, DeviceNotificationsSnapshot};
use crate::diagnostics::service::DiagnosticsService;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::state::app_state::AppState;

fn resolve_adb_and_serial(
    state: &AppState,
    explicit_serial: Option<String>,
) -> Result<(Option<String>, String, Option<String>), AdbServiceError> {
    let guard = state.registry.lock().map_err(|_| {
        AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se pudo leer el estado interno de la aplicación.",
            None,
        )
    })?;

    let target = explicit_serial
        .filter(|s| !s.trim().is_empty())
        .or_else(|| guard.active_device_serial.clone())
        .ok_or_else(|| {
            AdbServiceError::new(
                AdbErrorCode::DeviceNotSelected,
                "Selecciona un dispositivo Android antes de consultar diagnósticos.",
                None,
            )
        })?;

    Ok((guard.custom_adb_path.clone(), target, None))
}

#[tauri::command]
pub async fn get_device_diagnostics(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<SystemDiagnosticsSnapshot, AdbServiceError> {
    let (custom_adb, target_serial, label) = resolve_adb_and_serial(&state, serial)?;
    DiagnosticsService::collect_snapshot(custom_adb.as_deref(), &target_serial, label).await
}

#[tauri::command]
pub async fn get_device_notifications(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<DeviceNotificationsSnapshot, AdbServiceError> {
    let (custom_adb, target_serial, _) = resolve_adb_and_serial(&state, serial)?;
    fetch_device_notifications(custom_adb.as_deref(), &target_serial).await
}
