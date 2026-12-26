use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::state::app_state::AppState;
use crate::tools::fastboot::{
    FastbootSnapshot, reboot_fastboot_device as exec_fastboot_reboot,
    scan_fastboot_devices as exec_scan_fastboot,
};
use crate::tools::service::{
    DeviceRebootMode, JunkCleanResult, LogcatDumpResult, MediaRescueScanResult, SettingsTarget,
    ToolActionResult, ToolsService,
};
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
        .ok_or_else(|| {
            AdbServiceError::new(
                AdbErrorCode::DeviceNotSelected,
                "Selecciona un dispositivo Android antes de ejecutar herramientas avanzadas.",
                None,
            )
        })?;

    Ok((guard.custom_adb_path.clone(), target))
}

#[tauri::command]
pub async fn open_device_settings(
    state: State<'_, AppState>,
    target: SettingsTarget,
    serial: Option<String>,
) -> Result<ToolActionResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::open_settings_screen(custom_adb.as_deref(), &target_serial, target).await
}

#[tauri::command]
pub async fn reboot_device_mode(
    state: State<'_, AppState>,
    mode: DeviceRebootMode,
    serial: Option<String>,
) -> Result<ToolActionResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::reboot_device(custom_adb.as_deref(), &target_serial, mode).await
}

#[tauri::command]
pub async fn toggle_device_screen_lock(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<ToolActionResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::toggle_power_lock(custom_adb.as_deref(), &target_serial).await
}

#[tauri::command]
pub async fn get_device_logcat(
    state: State<'_, AppState>,
    line_count: Option<u32>,
    serial: Option<String>,
) -> Result<LogcatDumpResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::get_logcat_dump(custom_adb.as_deref(), &target_serial, line_count).await
}

#[tauri::command]
pub async fn optimize_device_memory(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<ToolActionResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::optimize_ram(custom_adb.as_deref(), &target_serial).await
}

#[tauri::command]
pub async fn scan_device_media_rescue(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<MediaRescueScanResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::scan_media_rescue(custom_adb.as_deref(), &target_serial).await
}

#[tauri::command]
pub async fn clean_device_junk_files(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<JunkCleanResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    ToolsService::clean_junk_files(custom_adb.as_deref(), &target_serial).await
}

#[tauri::command]
pub async fn scan_fastboot_devices(
    state: State<'_, AppState>,
) -> Result<FastbootSnapshot, AdbServiceError> {
    let custom_adb = state
        .registry
        .lock()
        .map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado interno de la aplicación.",
                None,
            )
        })?
        .custom_adb_path
        .clone();
    exec_scan_fastboot(custom_adb.as_deref()).await
}

#[tauri::command]
pub async fn reboot_fastboot_device(
    state: State<'_, AppState>,
    serial: String,
    target: String,
) -> Result<ToolActionResult, AdbServiceError> {
    let custom_adb = state
        .registry
        .lock()
        .map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado interno de la aplicación.",
                None,
            )
        })?
        .custom_adb_path
        .clone();
    exec_fastboot_reboot(custom_adb.as_deref(), &serial, &target).await
}
