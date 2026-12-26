use crate::activity::logger::ActivityLogger;
use crate::diagnostics::models::SystemDiagnosticsSnapshot;
use crate::diagnostics::parser::{
    format_uptime_seconds, parse_battery_dumpsys, parse_df_storage, parse_meminfo, parse_wm_display,
};
use crate::process::external_runner::{AdbServiceError, run_adb_command};
use crate::services::adb_service::AdbService;
use std::time::{SystemTime, UNIX_EPOCH};

const DIAGNOSTICS_TIMEOUT_MS: u64 = 6_000;

pub struct DiagnosticsService;

impl DiagnosticsService {
    /// Collects a complete, live diagnostic snapshot from the selected Android device.
    pub async fn collect_snapshot(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        device_label: Option<String>,
    ) -> Result<SystemDiagnosticsSnapshot, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // 1. Battery dumpsys
        let batt_args = ["-s", serial.as_str(), "shell", "dumpsys", "battery"];
        let battery = run_adb_command(&adb_binary, &batt_args, DIAGNOSTICS_TIMEOUT_MS)
            .await
            .ok()
            .and_then(|o| parse_battery_dumpsys(&o.stdout));

        // 2. Memory meminfo
        let mem_args = ["-s", serial.as_str(), "shell", "cat", "/proc/meminfo"];
        let memory = run_adb_command(&adb_binary, &mem_args, DIAGNOSTICS_TIMEOUT_MS)
            .await
            .ok()
            .and_then(|o| parse_meminfo(&o.stdout));

        // 3. Storage df
        let df_args = ["-s", serial.as_str(), "shell", "df", "-k", "/data"];
        let storage = run_adb_command(&adb_binary, &df_args, DIAGNOSTICS_TIMEOUT_MS)
            .await
            .ok()
            .and_then(|o| parse_df_storage(&o.stdout));

        // 4. Display wm size and wm density
        let size_args = ["-s", serial.as_str(), "shell", "wm", "size"];
        let size_out = run_adb_command(&adb_binary, &size_args, DIAGNOSTICS_TIMEOUT_MS)
            .await
            .map(|o| o.stdout)
            .unwrap_or_default();

        let density_args = ["-s", serial.as_str(), "shell", "wm", "density"];
        let density_out = run_adb_command(&adb_binary, &density_args, DIAGNOSTICS_TIMEOUT_MS)
            .await
            .map(|o| o.stdout)
            .unwrap_or_default();

        let display = parse_wm_display(&size_out, &density_out);

        // 5. Uptime & Load averages
        let uptime_args = ["-s", serial.as_str(), "shell", "cat", "/proc/uptime"];
        let (uptime_seconds, uptime_formatted) =
            run_adb_command(&adb_binary, &uptime_args, DIAGNOSTICS_TIMEOUT_MS)
                .await
                .ok()
                .and_then(|o| {
                    let first = o.stdout.split_whitespace().next()?.to_string();
                    let secs = first.parse::<f64>().ok()? as u64;
                    Some((Some(secs), Some(format_uptime_seconds(secs))))
                })
                .unwrap_or((None, None));

        let load_args = ["-s", serial.as_str(), "shell", "cat", "/proc/loadavg"];
        let cpu_load_averages = run_adb_command(&adb_binary, &load_args, DIAGNOSTICS_TIMEOUT_MS)
            .await
            .ok()
            .map(|o| {
                o.stdout
                    .split_whitespace()
                    .take(3)
                    .filter_map(|s| s.parse::<f32>().ok())
                    .collect()
            })
            .unwrap_or_default();

        // 6. Device system properties
        let soc_args = [
            "-s",
            serial.as_str(),
            "shell",
            "getprop",
            "ro.board.platform",
        ];
        let soc_platform = run_adb_command(&adb_binary, &soc_args, 2_000)
            .await
            .ok()
            .map(|o| o.stdout.trim().to_string())
            .filter(|s| !s.is_empty());

        let abi_args = [
            "-s",
            serial.as_str(),
            "shell",
            "getprop",
            "ro.product.cpu.abi",
        ];
        let cpu_abi = run_adb_command(&adb_binary, &abi_args, 2_000)
            .await
            .ok()
            .map(|o| o.stdout.trim().to_string())
            .filter(|s| !s.is_empty());

        let ver_args = [
            "-s",
            serial.as_str(),
            "shell",
            "getprop",
            "ro.build.version.release",
        ];
        let android_version = run_adb_command(&adb_binary, &ver_args, 2_000)
            .await
            .ok()
            .map(|o| o.stdout.trim().to_string())
            .filter(|s| !s.is_empty());

        let sdk_args = [
            "-s",
            serial.as_str(),
            "shell",
            "getprop",
            "ro.build.version.sdk",
        ];
        let sdk_int = run_adb_command(&adb_binary, &sdk_args, 2_000)
            .await
            .ok()
            .and_then(|o| o.stdout.trim().parse::<u32>().ok());

        let checked_at = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        ActivityLogger::log(
            "diagnostic_refresh",
            "Diagnóstico actualizado",
            format!(
                "Batería: {}%, RAM ocupada: {}%",
                battery.as_ref().map(|b| b.level).unwrap_or(0),
                memory.as_ref().map(|m| m.ram_percent_used).unwrap_or(0)
            ),
            Some(serial.clone()),
            "success",
        );

        Ok(SystemDiagnosticsSnapshot {
            serial,
            device_label,
            battery,
            memory,
            storage,
            display,
            uptime_seconds,
            uptime_formatted,
            cpu_load_averages,
            soc_platform,
            cpu_abi,
            android_version,
            sdk_int,
            checked_at_epoch_ms: checked_at,
        })
    }
}
