use crate::files::parser::{
    AndroidDirectoryListing, AndroidPathMetadata, FileTransferDirection, FileTransferProgress,
    FsEntryKind, LocalDirectoryListing,
};
use crate::files::service::FilesService;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::state::app_state::AppState;
use tauri::State;
use tauri::ipc::Channel;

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
                "Selecciona un dispositivo Android antes de explorar archivos.",
                None,
            )
        })?;

    Ok((guard.custom_adb_path.clone(), target))
}

#[tauri::command]
pub async fn list_android_directory(
    state: State<'_, AppState>,
    path: String,
    serial: Option<String>,
) -> Result<AndroidDirectoryListing, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    FilesService::list_android_directory(custom_adb.as_deref(), &target_serial, &path).await
}

#[tauri::command]
pub async fn get_android_path_metadata(
    state: State<'_, AppState>,
    path: String,
    serial: Option<String>,
) -> Result<AndroidPathMetadata, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    FilesService::get_android_metadata(custom_adb.as_deref(), &target_serial, &path).await
}

#[tauri::command]
pub async fn create_android_directory(
    state: State<'_, AppState>,
    parent_path: String,
    folder_name: String,
    serial: Option<String>,
) -> Result<String, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    FilesService::create_android_directory(
        custom_adb.as_deref(),
        &target_serial,
        &parent_path,
        &folder_name,
    )
    .await
}

#[tauri::command]
pub async fn rename_android_entry(
    state: State<'_, AppState>,
    source_path: String,
    new_name: String,
    allow_overwrite: bool,
    serial: Option<String>,
) -> Result<String, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    FilesService::rename_android_entry(
        custom_adb.as_deref(),
        &target_serial,
        &source_path,
        &new_name,
        allow_overwrite,
    )
    .await
}

#[tauri::command]
pub async fn delete_android_entry(
    state: State<'_, AppState>,
    target_path: String,
    kind: FsEntryKind,
    serial: Option<String>,
) -> Result<(), AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    FilesService::delete_android_entry(custom_adb.as_deref(), &target_serial, &target_path, kind)
        .await
}

#[tauri::command]
pub async fn list_local_directory(
    path: Option<String>,
) -> Result<LocalDirectoryListing, AdbServiceError> {
    FilesService::list_local_directory(path.as_deref())
}

#[tauri::command]
pub async fn pick_upload_file() -> Result<Option<String>, AdbServiceError> {
    FilesService::pick_local_file_dialog(
        "Seleccionar archivo del PC para transferir a Android",
        "Todos los archivos (*.*)|*.*",
    )
    .await
}

#[tauri::command]
pub async fn transfer_device_file(
    state: State<'_, AppState>,
    direction: FileTransferDirection,
    source_path: String,
    destination_dir: String,
    allow_overwrite: bool,
    serial: Option<String>,
    on_progress: Channel<FileTransferProgress>,
) -> Result<FileTransferProgress, AdbServiceError> {
    let (custom_adb, target_serial) = resolve_adb_and_serial(&state, serial)?;
    FilesService::transfer_file(
        custom_adb.as_deref(),
        &target_serial,
        direction,
        &source_path,
        &destination_dir,
        allow_overwrite,
        &state.file_transfer_cancel,
        on_progress,
    )
    .await
}

#[tauri::command]
pub async fn cancel_file_transfer(state: State<'_, AppState>) -> Result<bool, AdbServiceError> {
    Ok(state.file_transfer_cancel.cancel_active())
}
