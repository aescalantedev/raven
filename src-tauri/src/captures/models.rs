use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MediaCaptureKind {
    Screenshot,
    ScreenRecording,
    Photo,
    CameraRecording,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaCaptureItem {
    pub id: String,
    pub kind: MediaCaptureKind,
    pub file_name: String,
    pub file_path: String,
    pub preview_data_url: Option<String>,
    pub created_at: String,
    pub created_at_epoch_ms: u64,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub size_bytes: u64,
    pub duration_seconds: Option<u32>,
    pub device_serial: Option<String>,
    pub device_model: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingStatus {
    pub is_recording: bool,
    pub start_time_epoch_ms: Option<u64>,
    pub elapsed_seconds: u32,
    pub output_file_name: Option<String>,
    pub device_serial: Option<String>,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartRecordingOptions {
    pub bit_rate_bps: Option<u32>,
    pub time_limit_seconds: Option<u32>,
    pub max_width: Option<u32>,
    pub max_height: Option<u32>,
}
