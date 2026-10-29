use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use crate::camera::session_manager::CameraSessionManager;
use crate::files::service::FileTransferCancelHandle;
use crate::process::external_runner::{BinaryResolutionStrategy, ProcessSubsystemSummary};
use crate::scrcpy::session_manager::ScrcpySessionManager;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistedSettings {
    pub custom_adb_path: Option<String>,
}

/// Internal mutable registry protected by a Mutex inside AppState.
#[derive(Debug, Default)]
pub struct RuntimeRegistry {
    pub active_device_serial: Option<String>,
    pub custom_adb_path: Option<String>,
    pub custom_scrcpy_server_path: Option<String>,
    pub config_file_path: Option<PathBuf>,
    pub process_summary: ProcessSubsystemSummary,
}

impl RuntimeRegistry {
    pub fn sync_adb_strategy(&mut self) {
        self.process_summary.adb_strategy = match &self.custom_adb_path {
            Some(path) if !path.trim().is_empty() => {
                BinaryResolutionStrategy::CustomPath(path.trim().to_string())
            }
            _ => BinaryResolutionStrategy::BundledSidecar,
        };
    }

    pub fn save_settings_to_disk(&self) -> Result<(), String> {
        let Some(ref config_path) = self.config_file_path else {
            return Ok(());
        };

        if let Some(parent) = config_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("No se pudo crear el directorio de configuración: {e}"))?;
        }

        let payload = PersistedSettings {
            custom_adb_path: self.custom_adb_path.clone(),
        };
        let serialized = serde_json::to_string_pretty(&payload)
            .map_err(|e| format!("Error al serializar la configuración: {e}"))?;

        fs::write(config_path, serialized)
            .map_err(|e| format!("No se pudo guardar el archivo de configuración: {e}"))
    }
}

/// Application-wide shared state managed by Tauri.
#[derive(Debug, Default)]
pub struct AppState {
    pub registry: Mutex<RuntimeRegistry>,
    pub scrcpy_manager: ScrcpySessionManager,
    pub camera_manager: CameraSessionManager,
    pub file_transfer_cancel: FileTransferCancelHandle,
}

impl AppState {
    pub fn new() -> Self {
        Self::with_config_path(None)
    }

    pub fn with_config_path(config_file_path: Option<PathBuf>) -> Self {
        let mut registry = RuntimeRegistry {
            config_file_path: config_file_path.clone(),
            ..Default::default()
        };

        if let Some(path) = config_file_path {
            if let Ok(raw) = fs::read_to_string(path) {
                if let Ok(parsed) = serde_json::from_str::<PersistedSettings>(&raw) {
                    registry.custom_adb_path = parsed.custom_adb_path;
                    registry.sync_adb_strategy();
                }
            }
        }

        Self {
            registry: Mutex::new(registry),
            scrcpy_manager: ScrcpySessionManager::new(),
            camera_manager: CameraSessionManager::new(),
            file_transfer_cancel: FileTransferCancelHandle::default(),
        }
    }
}
