use serde::{Deserialize, Serialize};

/// Detailed battery hardware metrics.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryDiagnostics {
    pub level: u8,
    pub scale: u8,
    pub status: String,
    pub is_charging: bool,
    pub health: String,
    pub present: bool,
    pub temperature_celsius: Option<f32>,
    pub voltage_mv: Option<u32>,
    pub technology: String,
    pub power_source: String,
}

/// Detailed RAM and Swap memory metrics.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryDiagnostics {
    pub ram_total_kb: u64,
    pub ram_free_kb: u64,
    pub ram_available_kb: u64,
    pub ram_used_kb: u64,
    pub ram_percent_used: u8,
    pub swap_total_kb: u64,
    pub swap_free_kb: u64,
}

/// Detailed internal storage partition metrics.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageDiagnostics {
    pub data_total_bytes: u64,
    pub data_used_bytes: u64,
    pub data_available_bytes: u64,
    pub data_percent_used: u8,
}

/// Display resolution and density metrics.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayDiagnostics {
    pub physical_width: u32,
    pub physical_height: u32,
    pub physical_density_dpi: u32,
    pub override_density_dpi: Option<u32>,
}

/// Comprehensive real-time diagnostic snapshot of an Android device.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemDiagnosticsSnapshot {
    pub serial: String,
    pub device_label: Option<String>,
    pub battery: Option<BatteryDiagnostics>,
    pub memory: Option<MemoryDiagnostics>,
    pub storage: Option<StorageDiagnostics>,
    pub display: Option<DisplayDiagnostics>,
    pub uptime_seconds: Option<u64>,
    pub uptime_formatted: Option<String>,
    pub cpu_load_averages: Vec<f32>,
    pub soc_platform: Option<String>,
    pub cpu_abi: Option<String>,
    pub android_version: Option<String>,
    pub sdk_int: Option<u32>,
    pub checked_at_epoch_ms: u64,
}
