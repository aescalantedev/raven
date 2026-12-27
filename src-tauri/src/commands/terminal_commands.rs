use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::state::app_state::AppState;
use crate::terminal::service::{TerminalExecutionResult, TerminalService};
use tauri::State;

fn resolve_adb_and_serial(
    state: &AppState,
    explicit_serial: Option<String>,
) -> Result<(Option<String>, String), AdbServiceError> {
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
        .unwrap_or_default();

    Ok((guard.custom_adb_path.clone(), target))
}

#[tauri::command]
pub async fn execute_terminal_command(
    state: State<'_, AppState>,
    command: String,
    serial: Option<String>,
    unrestricted: Option<bool>,
) -> Result<TerminalExecutionResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    TerminalService::execute(
        custom_adb.as_deref(),
        &target_serial,
        &command,
        unrestricted.unwrap_or(false),
    )
    .await
}
