use crate::services::diagnostic_service::{BackendHealthStatus, DiagnosticService};
use crate::state::app_state::AppState;
use tauri::State;

/// Verifies IPC connectivity and returns the native runtime readiness snapshot.
#[tauri::command]
pub fn get_backend_health(state: State<'_, AppState>) -> Result<BackendHealthStatus, String> {
    DiagnosticService::evaluate_health(&state)
}
