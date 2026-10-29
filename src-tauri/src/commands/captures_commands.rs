use tauri::State;
use crate::captures::gallery_store::GalleryStore;
use crate::captures::models::{
    MediaCaptureItem, RecordingStatus, StartRecordingOptions,
};
use crate::captures::recorder::ScreenRecorder;
use crate::captures::service::CapturesService;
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
                "Selecciona un dispositivo Android antes de realizar capturas.",
                None,
            )
        })?;

    Ok((guard.custom_adb_path.clone(), target, None))
}

#[tauri::command]
pub async fn take_device_screenshot(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<MediaCaptureItem, AdbServiceError> {
    let (custom_adb, target_serial, model) = resolve_adb_and_serial(&state, serial)?;
    CapturesService::take_screenshot(custom_adb.as_deref(), &target_serial, model).await
}

#[tauri::command]
pub async fn start_screen_recording(
    state: State<'_, AppState>,
    serial: Option<String>,
    options: Option<StartRecordingOptions>,
) -> Result<RecordingStatus, AdbServiceError> {
    let (custom_adb, target_serial, model) = resolve_adb_and_serial(&state, serial)?;
    ScreenRecorder::start_recording(custom_adb.as_deref(), &target_serial, model, options).await
}

#[tauri::command]
pub async fn stop_screen_recording(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<MediaCaptureItem, AdbServiceError> {
    let (custom_adb, target_serial, _) = resolve_adb_and_serial(&state, serial)?;
    ScreenRecorder::stop_recording(custom_adb.as_deref(), &target_serial).await
}

#[tauri::command]
pub async fn get_screen_recording_status() -> Result<RecordingStatus, AdbServiceError> {
    Ok(ScreenRecorder::get_recording_status())
}

#[tauri::command]
pub async fn list_media_captures() -> Result<Vec<MediaCaptureItem>, AdbServiceError> {
    Ok(GalleryStore::list_items())
}

#[tauri::command]
pub async fn delete_media_capture(id: String) -> Result<bool, AdbServiceError> {
    GalleryStore::delete_item(&id)
}

#[tauri::command]
pub async fn open_media_capture(id: String) -> Result<String, AdbServiceError> {
    GalleryStore::open_item(&id)
}

#[tauri::command]
pub async fn reveal_media_capture(id: String) -> Result<String, AdbServiceError> {
    GalleryStore::reveal_in_explorer(&id)
}
