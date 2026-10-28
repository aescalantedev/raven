use tauri::State;
use crate::apps::parser::{
    AndroidPackageDetails, AndroidPackageSummary, ApkInstallResult, PackageStateChangeResult,
    UninstallMode, UninstallPackageResult,
};
use crate::apps::service::AppsService;
use crate::files::service::FilesService;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::state::app_state::AppState;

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
                "Selecciona un dispositivo Android antes de gestionar aplicaciones.",
                None,
            )
        })?;

    Ok((guard.custom_adb_path.clone(), target))
}

#[tauri::command]
pub async fn list_device_packages(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<Vec<AndroidPackageSummary>, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::list_packages(custom_adb.as_deref(), &target_serial).await
}

#[tauri::command]
pub async fn get_device_package_details(
    state: State<'_, AppState>,
    package_name: String,
    serial: Option<String>,
) -> Result<AndroidPackageDetails, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::get_package_details(custom_adb.as_deref(), &target_serial, &package_name).await
}

#[tauri::command]
pub async fn launch_device_package(
    state: State<'_, AppState>,
    package_name: String,
    serial: Option<String>,
) -> Result<String, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::launch_package(custom_adb.as_deref(), &target_serial, &package_name).await
}

#[tauri::command]
pub async fn pick_apk_file() -> Result<Option<String>, AdbServiceError> {
    FilesService::pick_local_file_dialog(
        "Seleccionar paquete APK para instalar en Android",
        "Paquetes Android APK (*.apk)|*.apk|Todos los archivos (*.*)|*.*",
    )
    .await
}

#[tauri::command]
pub async fn install_device_apk(
    state: State<'_, AppState>,
    apk_path: String,
    serial: Option<String>,
) -> Result<ApkInstallResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::install_apk(custom_adb.as_deref(), &target_serial, &apk_path).await
}

#[tauri::command]
pub async fn uninstall_device_package(
    state: State<'_, AppState>,
    package_name: String,
    mode: UninstallMode,
    serial: Option<String>,
) -> Result<UninstallPackageResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::uninstall_package(custom_adb.as_deref(), &target_serial, &package_name, mode).await
}

#[tauri::command]
pub async fn set_device_package_enabled(
    state: State<'_, AppState>,
    package_name: String,
    enabled: bool,
    serial: Option<String>,
) -> Result<PackageStateChangeResult, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::set_package_enabled(
        custom_adb.as_deref(),
        &target_serial,
        &package_name,
        enabled,
    )
    .await
}

#[tauri::command]
pub async fn get_device_package_icon(
    state: State<'_, AppState>,
    package_name: String,
    serial: Option<String>,
) -> Result<Option<String>, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    AppsService::get_package_icon(custom_adb.as_deref(), &target_serial, &package_name).await
}
