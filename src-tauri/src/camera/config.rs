use serde::{Deserialize, Serialize};

/// Configuration parameters for streaming an Android hardware camera via `scrcpy-server`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CameraSessionConfig {
    /// Target camera ID (e.g. `"0"` for main back camera, `"1"` for front selfie camera).
    pub camera_id: String,
    /// Facing direction (`"back"`, `"front"`, or `"external"`).
    pub camera_facing: Option<String>,
    /// Maximum dimension bound (`0` = device native or e.g. `1080`, `1920`, `1280`, `720`).
    pub max_size: u16,
    /// Target frame rate (e.g. `30` or `60`).
    pub fps: u8,
    /// Target video bitrate in bits per second (e.g. `8_000_000` for 8 Mbps).
    pub bit_rate: u32,
    /// High-speed camera mode (slow motion if supported).
    pub high_speed: bool,
}

impl Default for CameraSessionConfig {
    fn default() -> Self {
        Self {
            camera_id: "0".to_string(),
            camera_facing: Some("back".to_string()),
            max_size: 1920,
            fps: 30,
            bit_rate: 8_000_000,
            high_speed: false,
        }
    }
}

impl CameraSessionConfig {
    pub fn sanitized(&self) -> Self {
        Self {
            camera_id: if self.camera_id.trim().is_empty() {
                "0".to_string()
            } else {
                self.camera_id.trim().to_string()
            },
            camera_facing: self.camera_facing.clone(),
            max_size: if self.max_size == 0 {
                0
            } else {
                self.max_size.clamp(320, 4096) & !7
            },
            fps: self.fps.clamp(15, 60),
            bit_rate: self.bit_rate.clamp(500_000, 30_000_000),
            high_speed: self.high_speed,
        }
    }
}
