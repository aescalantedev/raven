use crate::process::external_runner::{
    AdbErrorCode, AdbServiceError, BinaryResolutionStrategy, resolve_adb_binary, run_adb_command,
};
use crate::services::adb_parser::{
    AdbDeviceDetails, AdbDeviceListItem, AdbDeviceState, MdnsServiceKind, build_device_details,
    parse_adb_devices_l, parse_adb_mdns_services, parse_adb_version, validate_ip_port_endpoint,
    validate_pairing_code, validate_serial,
};
use serde::{Deserialize, Serialize};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const ADB_VERSION_TIMEOUT_MS: u64 = 4_000;
const ADB_LIST_TIMEOUT_MS: u64 = 6_000;
const ADB_QUERY_TIMEOUT_MS: u64 = 5_000;
const ADB_PAIR_CONNECT_TIMEOUT_MS: u64 = 10_000;

/// Status of the local ADB binary and configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbEnvironmentStatus {
    pub available: bool,
    pub version: Option<String>,
    pub resolved_executable_path: Option<String>,
    pub configured_custom_path: Option<String>,
    pub strategy: BinaryResolutionStrategy,
    pub error: Option<AdbServiceError>,
}

/// Snapshot returned when listing connected ADB devices.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbDevicesSnapshot {
    pub devices: Vec<AdbDeviceListItem>,
    pub selected_serial: Option<String>,
    pub checked_at_epoch_ms: u64,
}

/// Outcome of a wireless `adb pair` or `adb connect` operation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WirelessConnectionResult {
    pub paired_endpoint: Option<String>,
    pub connected_endpoint: Option<String>,
    pub auto_connected: bool,
    pub message: String,
}

/// Status returned when polling for QR code mDNS wireless pairing.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QrPairingPollResult {
    /// "waiting_scan" | "paired_and_connected" | "paired_only"
    pub state: String,
    pub paired_endpoint: Option<String>,
    pub connected_endpoint: Option<String>,
    pub message: String,
}

pub struct AdbService;

impl AdbService {
    /// Validates the device serial, resolves the ADB binary, and verifies that the device is
    /// currently connected and authorized (`AdbDeviceState::Device`).
    pub async fn ensure_device_ready(
        custom_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<(std::path::PathBuf, String), AdbServiceError> {
        let serial = validate_serial(raw_serial)?;
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let devices = Self::list_devices(custom_path).await?;
        let Some(target) = devices.into_iter().find(|d| d.serial == serial) else {
            return Err(AdbServiceError::new(
                AdbErrorCode::DeviceNotFound,
                format!("El dispositivo '{serial}' no se encuentra conectado."),
                None,
            ));
        };

        match target.state {
            AdbDeviceState::Device => Ok((binary_path, serial)),
            AdbDeviceState::Unauthorized | AdbDeviceState::Authorizing => {
                Err(AdbServiceError::new(
                    AdbErrorCode::DeviceUnauthorized,
                    "El dispositivo requiere autorización de depuración USB/Inalámbrica.",
                    Some("Desbloquea el teléfono y acepta el diálogo de depuración.".to_string()),
                ))
            }
            AdbDeviceState::Offline => Err(AdbServiceError::new(
                AdbErrorCode::DeviceOffline,
                "El dispositivo aparece como 'offline' en ADB.",
                None,
            )),
            AdbDeviceState::NoPermissions => Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                "Permisos insuficientes para comunicarse con el dispositivo.",
                None,
            )),
            AdbDeviceState::Unknown(state_label) => Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                format!("El dispositivo se encuentra en un estado no operativo: {state_label}."),
                None,
            )),
        }
    }

    pub async fn check_environment(custom_path: Option<&str>) -> AdbEnvironmentStatus {
        let configured_custom_path = custom_path
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string);

        let (binary_path, strategy) = match resolve_adb_binary(custom_path) {
            Ok(pair) => pair,
            Err(err) => {
                return AdbEnvironmentStatus {
                    available: false,
                    version: None,
                    resolved_executable_path: None,
                    configured_custom_path,
                    strategy: BinaryResolutionStrategy::BundledSidecar,
                    error: Some(err),
                };
            }
        };

        match run_adb_command(&binary_path, &["version"], ADB_VERSION_TIMEOUT_MS).await {
            Ok(output) if output.exit_code == Some(0) => AdbEnvironmentStatus {
                available: true,
                version: parse_adb_version(&output.stdout),
                resolved_executable_path: Some(binary_path.to_string_lossy().to_string()),
                configured_custom_path,
                strategy,
                error: None,
            },
            Ok(output) => AdbEnvironmentStatus {
                available: false,
                version: None,
                resolved_executable_path: Some(binary_path.to_string_lossy().to_string()),
                configured_custom_path,
                strategy,
                error: Some(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "El motor interno de ADB devolvió un código de error al verificar su estado.",
                    Some(output.stderr.trim().to_string()),
                )),
            },
            Err(err) => AdbEnvironmentStatus {
                available: false,
                version: None,
                resolved_executable_path: Some(binary_path.to_string_lossy().to_string()),
                configured_custom_path,
                strategy,
                error: Some(err),
            },
        }
    }

    pub async fn list_devices(
        custom_path: Option<&str>,
    ) -> Result<Vec<AdbDeviceListItem>, AdbServiceError> {
        let (binary_path, _) = resolve_adb_binary(custom_path)?;
        let output = run_adb_command(&binary_path, &["devices", "-l"], ADB_LIST_TIMEOUT_MS).await?;

        if output.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Error al consultar la lista de dispositivos en ADB.",
                Some(output.stderr.trim().to_string()),
            ));
        }

        Ok(parse_adb_devices_l(&output.stdout))
    }

    pub async fn get_device_details(
        custom_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<AdbDeviceDetails, AdbServiceError> {
        let serial = validate_serial(raw_serial)?;
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let devices = Self::list_devices(custom_path).await?;
        let Some(target) = devices.into_iter().find(|d| d.serial == serial) else {
            return Err(AdbServiceError::new(
                AdbErrorCode::DeviceNotFound,
                format!("El dispositivo '{serial}' ya no se encuentra conectado."),
                None,
            ));
        };

        match target.state {
            AdbDeviceState::Unauthorized => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::DeviceUnauthorized,
                    "El dispositivo requiere autorización de depuración USB/Inalámbrica.",
                    Some(
                        "Desbloquea la pantalla de tu teléfono Android y acepta la ventana '¿Permitir depuración USB?'."
                            .to_string(),
                    ),
                ));
            }
            AdbDeviceState::Offline => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::DeviceOffline,
                    "El dispositivo aparece como 'offline' en ADB.",
                    Some(
                        "Reconecta el cable USB o verifica que la depuración inalámbrica siga activa en la misma red."
                            .to_string(),
                    ),
                ));
            }
            AdbDeviceState::Authorizing => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::DeviceUnauthorized,
                    "El dispositivo está en proceso de autorización con ADB.",
                    None,
                ));
            }
            AdbDeviceState::NoPermissions => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::DeviceUnauthorized,
                    "Permisos insuficientes para comunicarse con el dispositivo.",
                    None,
                ));
            }
            AdbDeviceState::Unknown(ref state_label) => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    format!(
                        "El dispositivo se encuentra en un estado no operativo: {state_label}."
                    ),
                    None,
                ));
            }
            AdbDeviceState::Device => {}
        }

        // Verify live state via `adb -s <serial> get-state`
        let state_args = ["-s", serial.as_str(), "get-state"];
        let state_check = run_adb_command(&binary_path, &state_args, ADB_QUERY_TIMEOUT_MS).await?;

        if state_check.exit_code != Some(0) {
            let stderr_lower = state_check.stderr.to_lowercase();
            if stderr_lower.contains("unauthorized") {
                return Err(AdbServiceError::new(
                    AdbErrorCode::DeviceUnauthorized,
                    "El dispositivo aún no ha sido autorizado en Android.",
                    Some(state_check.stderr.trim().to_string()),
                ));
            }
            if stderr_lower.contains("offline") {
                return Err(AdbServiceError::new(
                    AdbErrorCode::DeviceOffline,
                    "El dispositivo pasó a estado offline.",
                    Some(state_check.stderr.trim().to_string()),
                ));
            }
            return Err(AdbServiceError::new(
                AdbErrorCode::DeviceNotFound,
                "No se pudo verificar el estado activo del dispositivo seleccionado.",
                Some(state_check.stderr.trim().to_string()),
            ));
        }

        // Query properties and battery with owned bindings (no macro temporary borrows)
        let getprop_args = ["-s", serial.as_str(), "shell", "getprop"];
        let getprop_res = run_adb_command(&binary_path, &getprop_args, ADB_QUERY_TIMEOUT_MS).await;

        let battery_args = ["-s", serial.as_str(), "shell", "dumpsys", "battery"];
        let battery_res = run_adb_command(&binary_path, &battery_args, ADB_QUERY_TIMEOUT_MS).await;

        let getprop_stdout = match getprop_res {
            Ok(out) if out.exit_code == Some(0) => Some(out.stdout),
            _ => None,
        };

        let battery_stdout = match battery_res {
            Ok(out) if out.exit_code == Some(0) => Some(out.stdout),
            _ => None,
        };

        let now_ms = current_epoch_ms();
        Ok(build_device_details(
            &target,
            getprop_stdout.as_deref(),
            battery_stdout.as_deref(),
            now_ms,
        ))
    }

    /// Connects to an already-paired wireless ADB endpoint (`adb connect <IP:Port>`).
    pub async fn connect_wireless(
        custom_path: Option<&str>,
        raw_endpoint: &str,
    ) -> Result<WirelessConnectionResult, AdbServiceError> {
        let (ip, port) = validate_ip_port_endpoint(raw_endpoint)?;
        let endpoint = format!("{ip}:{port}");
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let connect_args = ["connect", endpoint.as_str()];
        let output =
            run_adb_command(&binary_path, &connect_args, ADB_PAIR_CONNECT_TIMEOUT_MS).await?;

        let combined = format!("{}\n{}", output.stdout, output.stderr);
        let lower = combined.to_lowercase();

        if lower.contains("connected to") || lower.contains("already connected to") {
            return Ok(WirelessConnectionResult {
                paired_endpoint: None,
                connected_endpoint: Some(endpoint.clone()),
                auto_connected: true,
                message: format!("Conectado exitosamente a {endpoint}."),
            });
        }

        Err(AdbServiceError::new(
            AdbErrorCode::ConnectionFailed,
            format!("No se pudo establecer conexión con {endpoint}."),
            Some(combined.trim().to_string()),
        ))
    }

    /// Disconnects a wireless ADB endpoint (`adb disconnect <endpoint>`).
    pub async fn disconnect_wireless(
        custom_path: Option<&str>,
        raw_endpoint: &str,
    ) -> Result<(), AdbServiceError> {
        let serial = validate_serial(raw_endpoint)?;
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let args = ["disconnect", serial.as_str()];
        let _ = run_adb_command(&binary_path, &args, ADB_QUERY_TIMEOUT_MS).await?;

        crate::activity::logger::ActivityLogger::log(
            "adb_command",
            "Dispositivo Wi-Fi desconectado",
            format!("Endpoint: {serial}"),
            Some(serial),
            "success",
        );

        Ok(())
    }

    /// Pairs with an Android 11+ wireless debugging endpoint (`adb pair <IP:Port> <Code>`)
    /// and attempts automatic `adb connect` via mDNS discovery on the same IP.
    pub async fn pair_wireless(
        custom_path: Option<&str>,
        raw_endpoint: &str,
        raw_code: &str,
    ) -> Result<WirelessConnectionResult, AdbServiceError> {
        let (ip, port) = validate_ip_port_endpoint(raw_endpoint)?;
        let pairing_endpoint = format!("{ip}:{port}");
        let code = validate_pairing_code(raw_code)?;
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let pair_args = ["pair", pairing_endpoint.as_str(), code.as_str()];
        let pair_output =
            run_adb_command(&binary_path, &pair_args, ADB_PAIR_CONNECT_TIMEOUT_MS).await?;

        let combined = format!("{}\n{}", pair_output.stdout, pair_output.stderr);
        let lower = combined.to_lowercase();

        if !lower.contains("successfully paired") {
            return Err(AdbServiceError::new(
                AdbErrorCode::PairingFailed,
                format!("Falló la vinculación con {pairing_endpoint}."),
                Some(combined.trim().to_string()),
            ));
        }

        // After pairing, discover the `_adb-tls-connect._tcp` port for this IP via mDNS or device list
        let mut connected_endpoint: Option<String> = None;
        for _ in 0..8 {
            tokio::time::sleep(Duration::from_millis(500)).await;

            // 1. Check if device is already connected via ADB_MDNS_AUTO_CONNECT
            if let Ok(devices) = Self::list_devices(custom_path).await {
                if let Some(dev) = devices.into_iter().find(|d| d.serial.starts_with(&ip)) {
                    connected_endpoint = Some(dev.serial);
                    break;
                }
            }

            // 2. Discover via adb mdns services
            if let Ok(mdns_out) =
                run_adb_command(&binary_path, &["mdns", "services"], ADB_QUERY_TIMEOUT_MS).await
            {
                let services = parse_adb_mdns_services(&mdns_out.stdout);
                if let Some(connect_svc) = services
                    .into_iter()
                    .find(|s| s.service_kind == MdnsServiceKind::Connect && s.ip == ip)
                {
                    if let Ok(conn_res) =
                        Self::connect_wireless(custom_path, &connect_svc.endpoint).await
                    {
                        connected_endpoint = conn_res.connected_endpoint;
                        break;
                    }
                }
            }
        }

        let auto_connected = connected_endpoint.is_some();
        let message = if let Some(ref conn_ep) = connected_endpoint {
            format!("Dispositivo vinculado y conectado automáticamente en {conn_ep}.")
        } else {
            format!(
                "Vinculación exitosa con {pairing_endpoint}. Si no aparece automáticamente, usa la pestaña 'Conectar IP:Puerto'."
            )
        };

        Ok(WirelessConnectionResult {
            paired_endpoint: Some(pairing_endpoint),
            connected_endpoint,
            auto_connected,
            message,
        })
    }

    /// Polls `adb mdns services` for a QR pairing session (`_adb-tls-pairing._tcp`) and automatically
    /// runs `adb pair` + `adb connect` as soon as the phone scans the QR code.
    pub async fn poll_qr_pairing(
        custom_path: Option<&str>,
        raw_service_name: &str,
        raw_password: &str,
    ) -> Result<QrPairingPollResult, AdbServiceError> {
        let service_name = validate_serial(raw_service_name)?;
        let password = validate_pairing_code(raw_password)?;
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let mdns_out =
            run_adb_command(&binary_path, &["mdns", "services"], ADB_QUERY_TIMEOUT_MS).await?;

        let services = parse_adb_mdns_services(&mdns_out.stdout);

        // Find exact match for QR `service_name` or any active `_adb-tls-pairing._tcp` service on LAN
        let pairing_target = services
            .iter()
            .find(|s| s.service_kind == MdnsServiceKind::Pairing && s.instance_name == service_name)
            .or_else(|| {
                services
                    .iter()
                    .find(|s| s.service_kind == MdnsServiceKind::Pairing)
            });

        let Some(target) = pairing_target else {
            return Ok(QrPairingPollResult {
                state: "waiting_scan".to_string(),
                paired_endpoint: None,
                connected_endpoint: None,
                message: "Esperando escaneo del código QR desde el teléfono...".to_string(),
            });
        };

        let pair_result = Self::pair_wireless(custom_path, &target.endpoint, &password).await?;
        let state = if pair_result.auto_connected {
            "paired_and_connected".to_string()
        } else {
            "paired_only".to_string()
        };

        Ok(QrPairingPollResult {
            state,
            paired_endpoint: pair_result.paired_endpoint,
            connected_endpoint: pair_result.connected_endpoint,
            message: pair_result.message,
        })
    }

    /// Sends an Android hardware or navigation keyevent directly via ADB (`adb -s <serial> shell input keyevent <keycode>`).
    pub async fn send_keyevent(
        custom_path: Option<&str>,
        raw_serial: &str,
        keycode: i32,
    ) -> Result<(), AdbServiceError> {
        let serial = validate_serial(raw_serial)?;
        if !(1..=350).contains(&keycode) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                format!("Código de tecla Android inválido: {keycode}."),
                None,
            ));
        }

        let (binary_path, _) = resolve_adb_binary(custom_path)?;
        let keycode_str = keycode.to_string();
        let args = [
            "-s",
            serial.as_str(),
            "shell",
            "input",
            "keyevent",
            keycode_str.as_str(),
        ];

        let output = run_adb_command(&binary_path, &args, ADB_QUERY_TIMEOUT_MS).await?;
        if output.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo enviar el evento de botón al dispositivo por ADB.",
                Some(output.stderr.trim().to_string()),
            ));
        }

        Ok(())
    }

    /// Executes a predefined system UI or hardware toggle action via ADB.
    pub async fn execute_system_action(
        custom_path: Option<&str>,
        raw_serial: &str,
        action: &str,
    ) -> Result<(), AdbServiceError> {
        let serial = validate_serial(raw_serial)?;
        let (binary_path, _) = resolve_adb_binary(custom_path)?;

        let args: Vec<&str> = match action {
            "expand_notifications" => vec![
                "-s",
                serial.as_str(),
                "shell",
                "cmd",
                "statusbar",
                "expand-notifications",
            ],
            "collapse_panels" => vec![
                "-s",
                serial.as_str(),
                "shell",
                "cmd",
                "statusbar",
                "collapse",
            ],
            "wifi_on" => vec!["-s", serial.as_str(), "shell", "svc", "wifi", "enable"],
            "wifi_off" => vec!["-s", serial.as_str(), "shell", "svc", "wifi", "disable"],
            "bluetooth_on" => vec!["-s", serial.as_str(), "shell", "svc", "bluetooth", "enable"],
            "bluetooth_off" => vec![
                "-s",
                serial.as_str(),
                "shell",
                "svc",
                "bluetooth",
                "disable",
            ],
            "dnd_on" => vec![
                "-s",
                serial.as_str(),
                "shell",
                "settings",
                "put",
                "global",
                "zen_mode",
                "1",
            ],
            "dnd_off" => vec![
                "-s",
                serial.as_str(),
                "shell",
                "settings",
                "put",
                "global",
                "zen_mode",
                "0",
            ],
            _ => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    format!("Acción de sistema no reconocida: {action}"),
                    None,
                ));
            }
        };

        let output = run_adb_command(&binary_path, &args, ADB_QUERY_TIMEOUT_MS).await?;

        if output.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo ejecutar la acción del sistema por ADB.",
                Some(output.stderr.trim().to_string()),
            ));
        }

        crate::activity::logger::ActivityLogger::log(
            "adb_command",
            format!("Acción rápida: {action}"),
            format!("Dispositivo: {serial}"),
            Some(serial),
            "success",
        );

        Ok(())
    }
}

pub fn current_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
