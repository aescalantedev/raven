use crate::activity::logger::ActivityLogger;
use crate::process::external_runner::{
    AdbErrorCode, AdbServiceError, resolve_fastboot_binary, run_adb_command,
};
use crate::services::adb_parser::validate_serial;
use crate::tools::service::ToolActionResult;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Instant;

const FASTBOOT_TIMEOUT_MS: u64 = 5_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FastbootDeviceInfo {
    pub serial: String,
    pub mode: String,
    pub product: Option<String>,
    pub unlocked: Option<bool>,
    pub current_slot: Option<String>,
    pub bootloader_version: Option<String>,
    pub battery_voltage: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FastbootSnapshot {
    pub available: bool,
    pub devices: Vec<FastbootDeviceInfo>,
}

pub fn parse_fastboot_devices(raw: &str) -> Vec<(String, String)> {
    raw.lines()
        .filter_map(|line| {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return None;
            }
            let mut parts = trimmed.split_whitespace();
            let serial = parts.next()?.to_string();
            let mode = parts.next().unwrap_or("fastboot").to_string();
            Some((serial, mode))
        })
        .collect()
}

pub fn parse_fastboot_getvar(raw: &str) -> HashMap<String, String> {
    let mut vars = HashMap::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        let cleaned = trimmed
            .strip_prefix("(bootloader)")
            .unwrap_or(trimmed)
            .trim();
        if let Some((key, val)) = cleaned.split_once(':') {
            let k = key.trim().to_ascii_lowercase();
            let v = val.trim().to_string();
            if !k.is_empty() && !v.is_empty() && !k.starts_with("all") {
                vars.insert(k, v);
            }
        }
    }
    vars
}

pub async fn scan_fastboot_devices(
    custom_adb_path: Option<&str>,
) -> Result<FastbootSnapshot, AdbServiceError> {
    let Some(fastboot_bin) = resolve_fastboot_binary(custom_adb_path) else {
        return Ok(FastbootSnapshot {
            available: false,
            devices: Vec::new(),
        });
    };

    let list_out = run_adb_command(&fastboot_bin, &["devices"], FASTBOOT_TIMEOUT_MS).await?;
    let pairs = parse_fastboot_devices(&list_out.stdout);

    let mut devices = Vec::with_capacity(pairs.len());
    for (serial, mode) in pairs {
        if validate_serial(&serial).is_err() {
            continue;
        }
        let getvar_out = run_adb_command(
            &fastboot_bin,
            &["-s", serial.as_str(), "getvar", "all"],
            FASTBOOT_TIMEOUT_MS,
        )
        .await;

        let vars = match getvar_out {
            Ok(out) => {
                // `fastboot getvar all` prints variables on stderr
                let combined = format!("{}\n{}", out.stderr, out.stdout);
                parse_fastboot_getvar(&combined)
            }
            Err(_) => HashMap::new(),
        };

        let unlocked = vars
            .get("unlocked")
            .map(|v| v.eq_ignore_ascii_case("yes") || v == "true");

        devices.push(FastbootDeviceInfo {
            serial,
            mode,
            product: vars.get("product").cloned(),
            unlocked,
            current_slot: vars.get("current-slot").cloned(),
            bootloader_version: vars.get("version-bootloader").cloned(),
            battery_voltage: vars.get("battery-voltage").cloned(),
        });
    }

    Ok(FastbootSnapshot {
        available: true,
        devices,
    })
}

pub async fn reboot_fastboot_device(
    custom_adb_path: Option<&str>,
    raw_serial: &str,
    target: &str,
) -> Result<ToolActionResult, AdbServiceError> {
    let serial = validate_serial(raw_serial)?;
    let fastboot_bin = resolve_fastboot_binary(custom_adb_path).ok_or_else(|| {
        AdbServiceError::new(
            AdbErrorCode::AdbNotFound,
            "No se encontró el binario fastboot en platform-tools.",
            None,
        )
    })?;

    let args: Vec<&str> = match target {
        "system" => vec!["-s", serial.as_str(), "reboot"],
        "bootloader" => vec!["-s", serial.as_str(), "reboot-bootloader"],
        "recovery" => vec!["-s", serial.as_str(), "reboot", "recovery"],
        _ => {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                format!("Modo de reinicio fastboot no soportado: {target}"),
                None,
            ));
        }
    };

    let start = Instant::now();
    let out = run_adb_command(&fastboot_bin, &args, 8_000).await?;
    let duration_ms = start.elapsed().as_millis() as u64;

    if out.exit_code != Some(0) {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se pudo reiniciar el dispositivo desde Fastboot.",
            Some(format!("{} {}", out.stdout, out.stderr).trim().to_string()),
        ));
    }

    ActivityLogger::log_with_metrics(
        "fastboot",
        format!("Reinicio Fastboot -> {target}"),
        format!("Dispositivo: {serial}"),
        Some(serial),
        "success",
        out.exit_code,
        Some(duration_ms),
    );

    Ok(ToolActionResult {
        success: true,
        action: format!("fastboot_reboot_{target}"),
        message: format!("Reinicio Fastboot hacia {target} enviado correctamente."),
        duration_ms,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_fastboot_devices_and_getvar_all() {
        let dev_out = "25069PTEBG\tfastboot\n";
        let devices = parse_fastboot_devices(dev_out);
        assert_eq!(devices.len(), 1);
        assert_eq!(devices[0].0, "25069PTEBG");
        assert_eq!(devices[0].1, "fastboot");

        let var_out = r#"
(bootloader) version-bootloader: MTM-1.0
(bootloader) product: degas
(bootloader) unlocked: no
(bootloader) current-slot: a
(bootloader) battery-voltage: 4120mV
all: Done!
"#;
        let vars = parse_fastboot_getvar(var_out);
        assert_eq!(vars.get("product").map(String::as_str), Some("degas"));
        assert_eq!(vars.get("unlocked").map(String::as_str), Some("no"));
        assert_eq!(vars.get("current-slot").map(String::as_str), Some("a"));
    }
}
