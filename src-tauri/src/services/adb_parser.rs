use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// Normalized state reported by ADB for a connected endpoint.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdbDeviceState {
    Device,
    Unauthorized,
    Offline,
    Authorizing,
    NoPermissions,
    Unknown(String),
}

impl AdbDeviceState {
    pub fn from_token(token: &str) -> Self {
        match token.trim() {
            "device" => Self::Device,
            "unauthorized" => Self::Unauthorized,
            "offline" => Self::Offline,
            "authorizing" => Self::Authorizing,
            "no permissions" | "no_permissions" => Self::NoPermissions,
            other => Self::Unknown(other.to_string()),
        }
    }

    pub fn is_authorized(&self) -> bool {
        matches!(self, Self::Device)
    }
}

/// Transport type inferred reliably from the ADB serial and device attributes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdbConnectionMethod {
    Usb,
    Wireless,
    Unknown,
}

/// Summary entry parsed from `adb devices -l`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbDeviceListItem {
    pub serial: String,
    pub state: AdbDeviceState,
    pub is_authorized: bool,
    pub connection_method: AdbConnectionMethod,
    pub model_hint: Option<String>,
    pub product_hint: Option<String>,
    pub device_hint: Option<String>,
    pub transport_id: Option<String>,
}

/// Detailed hardware and system properties parsed from `getprop` and `dumpsys battery`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbDeviceDetails {
    pub serial: String,
    pub state: AdbDeviceState,
    pub is_authorized: bool,
    pub connection_method: AdbConnectionMethod,
    pub manufacturer: Option<String>,
    pub brand: Option<String>,
    pub model: Option<String>,
    pub marketing_name: Option<String>,
    pub android_version: Option<String>,
    pub sdk_int: Option<u32>,
    pub battery_level: Option<u8>,
    pub is_charging: Option<bool>,
    pub ip_endpoint: Option<String>,
    pub updated_at_epoch_ms: u64,
}

/// Validates an ADB device serial to prevent argument injection or malformed invocations.
pub fn validate_serial(serial: &str) -> Result<String, AdbServiceError> {
    let trimmed = serial.trim();
    if trimmed.is_empty() {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidSerial,
            "El identificador (serial) del dispositivo no puede estar vacío.",
            None,
        ));
    }

    if trimmed.len() > 128 {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidSerial,
            "El identificador del dispositivo excede la longitud máxima permitida.",
            None,
        ));
    }

    if trimmed.starts_with('-') {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidSerial,
            "El identificador del dispositivo no puede comenzar con un guion.",
            None,
        ));
    }

    let valid_chars = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | ':' | '-' | '_'));

    if !valid_chars {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidSerial,
            "El identificador del dispositivo contiene caracteres no permitidos.",
            None,
        ));
    }

    Ok(trimmed.to_string())
}

/// Validates an IPv4:port endpoint for `adb pair` or `adb connect`.
pub fn validate_ip_port_endpoint(raw_endpoint: &str) -> Result<(String, u16), AdbServiceError> {
    let trimmed = raw_endpoint.trim();
    let Some((host, port_str)) = trimmed.rsplit_once(':') else {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidEndpoint,
            "El formato debe ser IP:Puerto (por ejemplo, 192.168.1.42:5555).",
            None,
        ));
    };

    let octets: Vec<&str> = host.split('.').collect();
    let is_ipv4 = octets.len() == 4
        && octets
            .iter()
            .all(|o| !o.is_empty() && o.parse::<u8>().is_ok());

    if !is_ipv4 {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidEndpoint,
            "La dirección IP proporcionada no es una dirección IPv4 válida.",
            None,
        ));
    }

    let Ok(port) = port_str.parse::<u16>() else {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidEndpoint,
            "El puerto debe ser un número entre 1 y 65535.",
            None,
        ));
    };

    if port == 0 {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidEndpoint,
            "El puerto no puede ser 0.",
            None,
        ));
    }

    Ok((host.to_string(), port))
}

/// Validates a wireless pairing code or password.
pub fn validate_pairing_code(raw_code: &str) -> Result<String, AdbServiceError> {
    let trimmed = raw_code.trim();
    if trimmed.is_empty() || trimmed.len() > 32 {
        return Err(AdbServiceError::new(
            AdbErrorCode::PairingFailed,
            "El código de vinculación debe tener entre 1 y 32 caracteres.",
            None,
        ));
    }

    if trimmed.starts_with('-')
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::PairingFailed,
            "El código de vinculación contiene caracteres no permitidos.",
            None,
        ));
    }

    Ok(trimmed.to_string())
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MdnsServiceKind {
    Pairing,
    Connect,
    Other(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MdnsDiscoveredService {
    pub instance_name: String,
    pub service_kind: MdnsServiceKind,
    pub endpoint: String,
    pub ip: String,
    pub port: u16,
}

/// Parses the output of `adb mdns services`.
pub fn parse_adb_mdns_services(stdout: &str) -> Vec<MdnsDiscoveredService> {
    let mut services = Vec::new();

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if line.is_empty()
            || line.starts_with("List of discovered mdns services")
            || line.starts_with('*')
        {
            continue;
        }

        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() < 3 {
            continue;
        }

        // In `adb mdns services`, the last column is ALWAYS the IP:Port endpoint.
        // The second-to-last column is the service type (e.g. `_adb-tls-connect._tcp`).
        // Preceding columns form the instance name, which can contain spaces or duplicate counters like `(2)`.
        let raw_endpoint = parts[parts.len() - 1];
        let raw_type = parts[parts.len() - 2].trim_end_matches('.');
        let instance_name = parts[..parts.len() - 2].join(" ");

        let Ok((ip, port)) = validate_ip_port_endpoint(raw_endpoint) else {
            continue;
        };

        let service_kind = match raw_type {
            "_adb-tls-pairing._tcp" => MdnsServiceKind::Pairing,
            "_adb-tls-connect._tcp" => MdnsServiceKind::Connect,
            other => MdnsServiceKind::Other(other.to_string()),
        };

        services.push(MdnsDiscoveredService {
            instance_name,
            service_kind,
            endpoint: format!("{ip}:{port}"),
            ip,
            port,
        });
    }

    services
}

/// Extracts the ADB version string from `adb version` stdout.
pub fn parse_adb_version(stdout: &str) -> Option<String> {
    for line in stdout.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Android Debug Bridge version") {
            let ver = rest.trim();
            if !ver.is_empty() {
                return Some(ver.to_string());
            }
        }
    }
    stdout
        .lines()
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(ToString::to_string)
}

/// Infers whether a device serial represents a wireless (TCP/IP or mDNS TLS) or USB transport.
pub fn infer_connection_method(serial: &str) -> AdbConnectionMethod {
    let trimmed = serial.trim();
    if trimmed.is_empty() {
        return AdbConnectionMethod::Unknown;
    }

    // mDNS TLS wireless debugging serials (e.g. adb-XXXX._adb-tls-connect._tcp)
    if trimmed.contains("_adb-tls-connect._tcp") || trimmed.contains("._tcp") {
        return AdbConnectionMethod::Wireless;
    }

    // IPv4:port format (e.g. 192.168.1.42:5555)
    if let Some((host, port)) = trimmed.rsplit_once(':') {
        let is_port_numeric = !port.is_empty() && port.chars().all(|c| c.is_ascii_digit());
        let octets: Vec<&str> = host.split('.').collect();
        let is_ipv4 = octets.len() == 4
            && octets
                .iter()
                .all(|o| !o.is_empty() && o.parse::<u8>().is_ok());
        if is_port_numeric && is_ipv4 {
            return AdbConnectionMethod::Wireless;
        }
    }

    AdbConnectionMethod::Usb
}

/// Parses the output of `adb devices -l` into structured `AdbDeviceListItem` records.
pub fn parse_adb_devices_l(stdout: &str) -> Vec<AdbDeviceListItem> {
    let mut devices = Vec::new();

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }

        // Ignore header and ADB daemon lifecycle messages
        if line.starts_with("List of devices attached")
            || line.starts_with('*')
            || line.starts_with("adb server")
        {
            continue;
        }

        let mut parts = line.split_whitespace();
        let Some(serial_raw) = parts.next() else {
            continue;
        };
        let Some(state_raw) = parts.next() else {
            continue;
        };

        let Ok(serial) = validate_serial(serial_raw) else {
            continue;
        };

        let mut remaining_tokens: Vec<&str> = parts.collect();
        let state = if state_raw == "no" && remaining_tokens.first() == Some(&"permissions") {
            remaining_tokens.remove(0);
            AdbDeviceState::NoPermissions
        } else {
            AdbDeviceState::from_token(state_raw)
        };

        let mut model_hint = None;
        let mut product_hint = None;
        let mut device_hint = None;
        let mut transport_id = None;

        for token in remaining_tokens {
            if let Some((k, v)) = token.split_once(':') {
                let clean_val = v.replace('_', " ").trim().to_string();
                if clean_val.is_empty() {
                    continue;
                }
                match k {
                    "model" => model_hint = Some(clean_val),
                    "product" => product_hint = Some(clean_val),
                    "device" => device_hint = Some(clean_val),
                    "transport_id" => transport_id = Some(clean_val),
                    _ => {}
                }
            }
        }

        let is_authorized = state.is_authorized();
        let connection_method = infer_connection_method(&serial);

        devices.push(AdbDeviceListItem {
            serial,
            state,
            is_authorized,
            connection_method,
            model_hint,
            product_hint,
            device_hint,
            transport_id,
        });
    }

    devices
}

/// Parses `adb -s <serial> shell getprop` bracketed key-value pairs (`[key]: [value]`).
pub fn parse_getprop_map(stdout: &str) -> HashMap<String, String> {
    let mut map = HashMap::new();

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if !line.starts_with('[') {
            continue;
        }

        let Some((left, right)) = line.split_once("]: [") else {
            continue;
        };

        let key = left.trim_start_matches('[').trim();
        let value = right.trim_end_matches(']').trim();

        if !key.is_empty() && !value.is_empty() {
            map.insert(key.to_string(), value.to_string());
        }
    }

    map
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ParsedBatteryInfo {
    pub percentage: Option<u8>,
    pub is_charging: Option<bool>,
}

/// Parses `adb -s <serial> shell dumpsys battery` output.
pub fn parse_battery_dumpsys(stdout: &str) -> ParsedBatteryInfo {
    let mut level: Option<u32> = None;
    let mut scale: Option<u32> = None;
    let mut ac_powered = false;
    let mut usb_powered = false;
    let mut wireless_powered = false;
    let mut status_code: Option<u32> = None;
    let mut found_power_field = false;

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        let Some((raw_key, raw_val)) = line.split_once(':') else {
            continue;
        };
        let key = raw_key.trim();
        let val = raw_val.trim();

        match key {
            "level" => {
                level = val.parse::<u32>().ok();
            }
            "scale" => {
                scale = val.parse::<u32>().ok();
            }
            "AC powered" => {
                found_power_field = true;
                ac_powered = val.eq_ignore_ascii_case("true");
            }
            "USB powered" => {
                found_power_field = true;
                usb_powered = val.eq_ignore_ascii_case("true");
            }
            "Wireless powered" | "Dock powered" => {
                found_power_field = true;
                if val.eq_ignore_ascii_case("true") {
                    wireless_powered = true;
                }
            }
            "status" => {
                status_code = val.parse::<u32>().ok();
            }
            _ => {}
        }
    }

    let percentage = match (level, scale) {
        (Some(lvl), Some(scl)) if scl > 0 => {
            let computed = ((lvl as f64 / scl as f64) * 100.0).round() as u32;
            Some(computed.min(100) as u8)
        }
        (Some(lvl), _) => Some(lvl.min(100) as u8),
        _ => None,
    };

    // BatteryManager.BATTERY_STATUS_CHARGING = 2, BATTERY_STATUS_FULL = 5
    let is_charging = if found_power_field || status_code.is_some() {
        Some(ac_powered || usb_powered || wireless_powered || status_code == Some(2))
    } else {
        None
    };

    ParsedBatteryInfo {
        percentage,
        is_charging,
    }
}

/// Combines list item metadata, `getprop` properties, and `dumpsys battery` into `AdbDeviceDetails`.
pub fn build_device_details(
    item: &AdbDeviceListItem,
    getprop_stdout: Option<&str>,
    battery_stdout: Option<&str>,
    updated_at_epoch_ms: u64,
) -> AdbDeviceDetails {
    let props = getprop_stdout.map(parse_getprop_map).unwrap_or_default();
    let battery = battery_stdout
        .map(parse_battery_dumpsys)
        .unwrap_or_default();

    let manufacturer = props.get("ro.product.manufacturer").cloned();
    let brand = props.get("ro.product.brand").cloned();
    let model = props
        .get("ro.product.model")
        .cloned()
        .or_else(|| item.model_hint.clone());
    let marketing_name = props
        .get("ro.product.marketname")
        .or_else(|| props.get("ro.config.marketing_name"))
        .or_else(|| props.get(" persist.sys.device_name"))
        .cloned();
    let android_version = props.get("ro.build.version.release").cloned();
    let sdk_int = props
        .get("ro.build.version.sdk")
        .and_then(|v| v.parse::<u32>().ok());

    let ip_endpoint = if item.connection_method == AdbConnectionMethod::Wireless {
        Some(item.serial.clone())
    } else {
        None
    };

    AdbDeviceDetails {
        serial: item.serial.clone(),
        state: item.state.clone(),
        is_authorized: item.is_authorized,
        connection_method: item.connection_method,
        manufacturer,
        brand,
        model,
        marketing_name,
        android_version,
        sdk_int,
        battery_level: battery.percentage,
        is_charging: battery.is_charging,
        ip_endpoint,
        updated_at_epoch_ms,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_adb_version_correctly() {
        let sample = "\
Android Debug Bridge version 1.0.41
Version 35.0.2-12147458
Installed as C:\\scrcpy\\adb.exe
Running on Windows 10.0.26200
";
        assert_eq!(parse_adb_version(sample), Some("1.0.41".to_string()));
    }

    #[test]
    fn parses_multiple_devices_with_states_and_transports() {
        let sample = "\
* daemon not running; starting now at tcp:5037
* daemon started successfully
List of devices attached
R58N318X92A            device product:aristotle model:2411DPN6CG device:aristotle transport_id:1
192.168.1.42:5555      unauthorized transport_id:2
emulator-5554          offline transport_id:3
adb-R58N-abc._adb-tls-connect._tcp device model:Pixel_8 transport_id:4
";
        let list = parse_adb_devices_l(sample);
        assert_eq!(list.len(), 4);

        assert_eq!(list[0].serial, "R58N318X92A");
        assert_eq!(list[0].state, AdbDeviceState::Device);
        assert!(list[0].is_authorized);
        assert_eq!(list[0].connection_method, AdbConnectionMethod::Usb);
        assert_eq!(list[0].model_hint.as_deref(), Some("2411DPN6CG"));
        assert_eq!(list[0].transport_id.as_deref(), Some("1"));

        assert_eq!(list[1].serial, "192.168.1.42:5555");
        assert_eq!(list[1].state, AdbDeviceState::Unauthorized);
        assert!(!list[1].is_authorized);
        assert_eq!(list[1].connection_method, AdbConnectionMethod::Wireless);

        assert_eq!(list[2].serial, "emulator-5554");
        assert_eq!(list[2].state, AdbDeviceState::Offline);
        assert!(!list[2].is_authorized);
        assert_eq!(list[2].connection_method, AdbConnectionMethod::Usb);

        assert_eq!(list[3].serial, "adb-R58N-abc._adb-tls-connect._tcp");
        assert_eq!(list[3].state, AdbDeviceState::Device);
        assert_eq!(list[3].connection_method, AdbConnectionMethod::Wireless);
        assert_eq!(list[3].model_hint.as_deref(), Some("Pixel 8"));
    }

    #[test]
    fn handles_empty_devices_output() {
        let sample = "List of devices attached\n\n";
        let list = parse_adb_devices_l(sample);
        assert!(list.is_empty());
    }

    #[test]
    fn parses_incomplete_getprop_and_battery_safely() {
        let getprop = "\
[ro.product.manufacturer]: [Xiaomi]
[ro.product.model]: [2411DPN6CG]
[ro.product.marketname]: [Xiaomi 15T]
[ro.build.version.release]: [15]
[ro.build.version.sdk]: [35]
[malformed_line_without_brackets]
";
        let battery = "\
Current Battery Service state:
  AC powered: false
  USB powered: true
  Wireless powered: false
  status: 2
  level: 78
  scale: 100
";
        let item = AdbDeviceListItem {
            serial: "192.168.1.42:5555".to_string(),
            state: AdbDeviceState::Device,
            is_authorized: true,
            connection_method: AdbConnectionMethod::Wireless,
            model_hint: None,
            product_hint: None,
            device_hint: None,
            transport_id: Some("1".to_string()),
        };

        let details = build_device_details(&item, Some(getprop), Some(battery), 1_700_000_000_000);
        assert_eq!(details.manufacturer.as_deref(), Some("Xiaomi"));
        assert_eq!(details.model.as_deref(), Some("2411DPN6CG"));
        assert_eq!(details.marketing_name.as_deref(), Some("Xiaomi 15T"));
        assert_eq!(details.android_version.as_deref(), Some("15"));
        assert_eq!(details.sdk_int, Some(35));
        assert_eq!(details.battery_level, Some(78));
        assert_eq!(details.is_charging, Some(true));
        assert_eq!(details.ip_endpoint.as_deref(), Some("192.168.1.42:5555"));
    }

    #[test]
    fn validates_serials_and_rejects_flag_injection() {
        assert!(validate_serial("R58N318X92A").is_ok());
        assert!(validate_serial("192.168.1.42:5555").is_ok());
        assert!(validate_serial("adb-R58N._adb-tls-connect._tcp").is_ok());

        assert!(validate_serial("").is_err());
        assert!(validate_serial("-s malicious").is_err());
        assert!(validate_serial("--help").is_err());
        assert!(validate_serial("serial with spaces").is_err());
        assert!(validate_serial("serial;rm").is_err());
    }

    #[test]
    fn normalizes_custom_battery_scale_and_no_permissions_state() {
        let battery_custom_scale = "\
Current Battery Service state:
  AC powered: false
  USB powered: false
  Wireless powered: true
  status: 2
  level: 39
  scale: 50
";
        let parsed = parse_battery_dumpsys(battery_custom_scale);
        assert_eq!(parsed.percentage, Some(78));
        assert_eq!(parsed.is_charging, Some(true));

        let no_perm_sample = "List of devices attached\n99001122\tno permissions (user in plugdev group?); see [http://developer.android.com]\n";
        let list = parse_adb_devices_l(no_perm_sample);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].serial, "99001122");
        assert_eq!(list[0].state, AdbDeviceState::NoPermissions);
        assert!(!list[0].is_authorized);
    }

    #[test]
    fn parses_mdns_services_and_validates_endpoints() {
        let sample = "\
List of discovered mdns services
studio-raven-901234\t_adb-tls-pairing._tcp.\t192.168.1.42:39123
adb-R58N318X92A-abc\t_adb-tls-connect._tcp.\t192.168.1.42:41885
";
        let services = parse_adb_mdns_services(sample);
        assert_eq!(services.len(), 2);
        assert_eq!(services[0].instance_name, "studio-raven-901234");
        assert_eq!(services[0].service_kind, MdnsServiceKind::Pairing);
        assert_eq!(services[0].endpoint, "192.168.1.42:39123");
        assert_eq!(services[0].ip, "192.168.1.42");
        assert_eq!(services[0].port, 39123);

        assert_eq!(services[1].service_kind, MdnsServiceKind::Connect);
        assert_eq!(services[1].endpoint, "192.168.1.42:41885");

        assert!(validate_ip_port_endpoint("192.168.1.42:5555").is_ok());
        assert!(validate_ip_port_endpoint("999.168.1.42:5555").is_err());
        assert!(validate_ip_port_endpoint("192.168.1.42").is_err());
        assert!(validate_pairing_code("482910").is_ok());
        assert!(validate_pairing_code("-bad").is_err());
    }
}
