use crate::activity::logger::{ActivityLogEntry, ActivityLogger};
use crate::process::external_runner::AdbServiceError;

#[tauri::command]
pub async fn get_recent_activity_logs(
    limit: Option<usize>,
) -> Result<Vec<ActivityLogEntry>, AdbServiceError> {
    Ok(ActivityLogger::list_recent(limit))
}

#[tauri::command]
pub async fn clear_activity_logs() -> Result<bool, AdbServiceError> {
    ActivityLogger::clear();
    Ok(true)
}

#[tauri::command]
pub async fn export_activity_logs(format_type: Option<String>) -> Result<String, AdbServiceError> {
    let fmt = format_type.unwrap_or_else(|| "json".to_string());
    Ok(ActivityLogger::export_logs(&fmt))
}
