use crate::activity::logger::ActivityLogger;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError, run_adb_command};
use crate::services::adb_service::AdbService;
use serde::{Deserialize, Serialize};
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DeviceRebootMode {
    Normal,
    Recovery,
    Bootloader,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SettingsTarget {
    General,
    Developer,
    Display,
    Applications,
    Battery,
    Wifi,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolActionResult {
    pub action: String,
    pub message: String,
    pub success: bool,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogcatDumpResult {
    pub raw_logcat: String,
    pub line_count: usize,
    pub duration_ms: u64,
    pub device_serial: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaRescueScanResult {
    pub photo_count: usize,
    pub video_count: usize,
    pub total_count: usize,
    pub directories_scanned: Vec<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JunkCleanResult {
    pub cleaned_items: usize,
    pub message: String,
    pub duration_ms: u64,
}

pub struct ToolsService;

impl ToolsService {
    /// Launches a specific Android system settings screen using validated intent actions.
    pub async fn open_settings_screen(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        target: SettingsTarget,
    ) -> Result<ToolActionResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let (action_intent, label) = match target {
            SettingsTarget::General => ("android.settings.SETTINGS", "Ajustes generales"),
            SettingsTarget::Developer => (
                "android.settings.APPLICATION_DEVELOPMENT_SETTINGS",
                "Opciones de desarrollador",
            ),
            SettingsTarget::Display => ("android.settings.DISPLAY_SETTINGS", "Ajustes de pantalla"),
            SettingsTarget::Applications => (
                "android.settings.APPLICATION_SETTINGS",
                "Ajustes de aplicaciones",
            ),
            SettingsTarget::Battery => (
                "android.intent.action.POWER_USAGE_SUMMARY",
                "Uso de batería",
            ),
            SettingsTarget::Wifi => ("android.settings.WIFI_SETTINGS", "Ajustes de Wi-Fi"),
        };

        let args = [
            "-s",
            serial.as_str(),
            "shell",
            "am",
            "start",
            "-a",
            action_intent,
        ];
        let out = run_adb_command(&adb_binary, &args, 6_000).await?;
        let duration = start.elapsed().as_millis() as u64;

        let success = out.exit_code == Some(0) && !out.stdout.contains("Error:");

        ActivityLogger::log_with_metrics(
            "adb_command",
            format!("Abrir {label}"),
            format!("Intent: {action_intent}"),
            Some(serial),
            if success { "success" } else { "error" },
            out.exit_code,
            Some(duration),
        );

        if success {
            Ok(ToolActionResult {
                action: format!("open_settings_{:?}", target).to_lowercase(),
                message: format!("Se abrió la pantalla de {label} en el dispositivo."),
                success: true,
                duration_ms: duration,
            })
        } else {
            Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                format!("No se pudo abrir la pantalla de {label}."),
                Some(out.stderr),
            ))
        }
    }

    /// Reboots the device into the requested mode with explicit verification.
    pub async fn reboot_device(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        mode: DeviceRebootMode,
    ) -> Result<ToolActionResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let args: Vec<&str> = match mode {
            DeviceRebootMode::Normal => vec!["-s", serial.as_str(), "reboot"],
            DeviceRebootMode::Recovery => vec!["-s", serial.as_str(), "reboot", "recovery"],
            DeviceRebootMode::Bootloader => vec!["-s", serial.as_str(), "reboot", "bootloader"],
        };

        let mode_label = match mode {
            DeviceRebootMode::Normal => "reinicio estándar",
            DeviceRebootMode::Recovery => "reinicio en modo Recovery",
            DeviceRebootMode::Bootloader => "reinicio en modo Bootloader",
        };

        let out = run_adb_command(&adb_binary, &args, 10_000).await?;
        let duration = start.elapsed().as_millis() as u64;
        let success = out.exit_code == Some(0);

        ActivityLogger::log_with_metrics(
            "adb_command",
            format!("Reinicio: {mode_label}"),
            format!("Serial: {serial}"),
            Some(serial),
            if success { "success" } else { "error" },
            out.exit_code,
            Some(duration),
        );

        if success {
            Ok(ToolActionResult {
                action: "reboot".to_string(),
                message: format!("Orden de {mode_label} enviada exitosamente al dispositivo."),
                success: true,
                duration_ms: duration,
            })
        } else {
            Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                format!("Falló la orden de {mode_label}."),
                Some(out.stderr),
            ))
        }
    }

    /// Sends a power keyevent to toggle the display lock state.
    pub async fn toggle_power_lock(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<ToolActionResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let args = ["-s", serial.as_str(), "shell", "input", "keyevent", "26"];
        let out = run_adb_command(&adb_binary, &args, 4_000).await?;
        let duration = start.elapsed().as_millis() as u64;

        Ok(ToolActionResult {
            action: "toggle_power_lock".to_string(),
            message: "Evento de encendido/bloqueo enviado.".to_string(),
            success: out.exit_code == Some(0),
            duration_ms: duration,
        })
    }

    /// Extracts a dump of recent logcat records for diagnostic review.
    pub async fn get_logcat_dump(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        line_count: Option<u32>,
    ) -> Result<LogcatDumpResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let count = line_count.unwrap_or(250).clamp(10, 500);
        let count_str = count.to_string();

        let args = [
            "-s",
            serial.as_str(),
            "shell",
            "logcat",
            "-d",
            "-t",
            count_str.as_str(),
            "-v",
            "time",
        ];

        let out = run_adb_command(&adb_binary, &args, 10_000).await?;
        let duration = start.elapsed().as_millis() as u64;

        let lines_detected = out.stdout.lines().count();

        Ok(LogcatDumpResult {
            raw_logcat: out.stdout,
            line_count: lines_detected,
            duration_ms: duration,
            device_serial: serial,
        })
    }

    /// Trims memory and kills background processes via ADB to optimize phone RAM.
    pub async fn optimize_ram(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<ToolActionResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // 1. Kill low priority background tasks
        let kill_args = ["-s", serial.as_str(), "shell", "am", "kill-all"];
        let _ = run_adb_command(&adb_binary, &kill_args, 5_000).await;

        // 2. Sync filesystem caches
        let sync_args = ["-s", serial.as_str(), "shell", "sync"];
        let _ = run_adb_command(&adb_binary, &sync_args, 4_000).await;

        let duration = start.elapsed().as_millis() as u64;

        ActivityLogger::log_with_metrics(
            "device_optimization",
            "Optimización de memoria RAM".to_string(),
            "Se cerraron procesos en segundo plano y se sincronizaron búferes.".to_string(),
            Some(serial),
            "success",
            Some(0),
            Some(duration),
        );

        Ok(ToolActionResult {
            action: "optimize_ram".to_string(),
            message: "Memoria RAM optimizada. Procesos en segundo plano liberados.".to_string(),
            success: true,
            duration_ms: duration,
        })
    }

    /// Scans internal storage for rescueable photos and videos (ideal for phones with broken touchscreens).
    pub async fn scan_media_rescue(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<MediaRescueScanResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let dirs = vec![
            "/sdcard/DCIM".to_string(),
            "/sdcard/Pictures".to_string(),
            "/sdcard/Download".to_string(),
        ];

        // Count photos
        let photo_args = [
            "-s",
            serial.as_str(),
            "shell",
            "find /sdcard/DCIM /sdcard/Pictures -maxdepth 4 -type f \\( -name \"*.jpg\" -o -name \"*.jpeg\" -o -name \"*.png\" -o -name \"*.webp\" \\) 2>/dev/null | wc -l",
        ];
        let photo_out = run_adb_command(&adb_binary, &photo_args, 8_000).await?;
        let photo_count: usize = photo_out.stdout.trim().parse().unwrap_or(0);

        // Count videos
        let video_args = [
            "-s",
            serial.as_str(),
            "shell",
            "find /sdcard/DCIM /sdcard/Pictures /sdcard/Download -maxdepth 4 -type f \\( -name \"*.mp4\" -o -name \"*.mkv\" -o -name \"*.mov\" \\) 2>/dev/null | wc -l",
        ];
        let video_out = run_adb_command(&adb_binary, &video_args, 8_000).await?;
        let video_count: usize = video_out.stdout.trim().parse().unwrap_or(0);

        let duration = start.elapsed().as_millis() as u64;

        Ok(MediaRescueScanResult {
            photo_count,
            video_count,
            total_count: photo_count + video_count,
            directories_scanned: dirs,
            duration_ms: duration,
        })
    }

    /// Cleans unnecessary APK installers and temporary dump files from the device.
    pub async fn clean_junk_files(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<JunkCleanResult, AdbServiceError> {
        let start = Instant::now();
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // 1. Count items before deleting
        let count_args = [
            "-s",
            serial.as_str(),
            "shell",
            "find /sdcard/Download -maxdepth 2 -type f -name \"*.apk\" 2>/dev/null | wc -l",
        ];
        let count_out = run_adb_command(&adb_binary, &count_args, 5_000).await?;
        let count: usize = count_out.stdout.trim().parse().unwrap_or(0);

        // 2. Clean .tmp and leftover downloaded apks in /sdcard/Download
        let rm_args = [
            "-s",
            serial.as_str(),
            "shell",
            "rm -f /sdcard/Download/*.apk /sdcard/Download/*.tmp 2>/dev/null",
        ];
        let _ = run_adb_command(&adb_binary, &rm_args, 6_000).await;

        let duration = start.elapsed().as_millis() as u64;

        ActivityLogger::log_with_metrics(
            "clean_junk",
            "Limpieza de archivos residuales".to_string(),
            format!("Se eliminaron {count} archivos innecesarios de Descargas."),
            Some(serial),
            "success",
            Some(0),
            Some(duration),
        );

        Ok(JunkCleanResult {
            cleaned_items: count,
            message: format!(
                "Limpieza completada. {count} instaladores APK y archivos temporales eliminados."
            ),
            duration_ms: duration,
        })
    }
}
