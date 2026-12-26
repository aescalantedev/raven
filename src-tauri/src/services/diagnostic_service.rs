use crate::process::external_runner::ProcessSubsystemSummary;
use crate::state::app_state::AppState;
use serde::{Deserialize, Serialize};

/// Serializable diagnostic snapshot returned over IPC to the React frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackendHealthStatus {
    pub app_name: String,
    pub version: String,
    pub ipc_ready: bool,
    pub active_device_serial: Option<String>,
    pub process_subsystem: ProcessSubsystemSummary,
}

pub struct DiagnosticService;

impl DiagnosticService {
    pub fn evaluate_health(state: &AppState) -> Result<BackendHealthStatus, String> {
        let guard = state
            .registry
            .lock()
            .map_err(|_| "Failed to acquire lock on RuntimeRegistry".to_string())?;

        Ok(BackendHealthStatus {
            app_name: "Raven".to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            ipc_ready: true,
            active_device_serial: guard.active_device_serial.clone(),
            process_subsystem: guard.process_summary.clone(),
        })
    }
}
