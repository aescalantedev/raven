use tauri::State;
use crate::process::external_runner::{
    validate_custom_adb_path, AdbErrorCode, AdbServiceError,
};
use crate::services::adb_parser::{validate_serial, AdbDeviceDetails};
use crate::services::adb_service::{
    current_epoch_ms, AdbDevicesSnapshot, AdbEnvironmentStatus, AdbService, QrPairingPollResult,
    WirelessConnectionResult,
};
use crate::state::app_state::AppState;

fn read_custom_adb_path(state: &AppState) -> Result<Option<String>, AdbServiceError> {
    let guard = state.registry.lock().map_err(|_| {
        AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se pudo adquirir el bloqueo de estado de la aplicación.",
            None,
        )
    })?;
    Ok(guard.custom_adb_path.clone())
}

/// Checks if ADB is available and returns its version and resolved path.
#[tauri::command]
pub async fn get_adb_environment_status(
    state: State<'_, AppState>,
) -> Result<AdbEnvironmentStatus, AdbServiceError> {
    let custom_path = read_custom_adb_path(&state)?;
    Ok(AdbService::check_environment(custom_path.as_deref()).await)
}

/// Updates or clears the custom ADB binary path and persists it to disk.
#[tauri::command]
pub async fn set_adb_custom_path(
    state: State<'_, AppState>,
    custom_path: Option<String>,
) -> Result<AdbEnvironmentStatus, AdbServiceError> {
    let normalized = match custom_path {
        Some(raw) if !raw.trim().is_empty() => {
            let valid_file = validate_custom_adb_path(raw.trim())?;
            Some(valid_file.to_string_lossy().to_string())
        }
        _ => None,
    };

    {
        let mut guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo actualizar el estado de configuración.",
                None,
            )
        })?;
        guard.custom_adb_path = normalized.clone();
        guard.sync_adb_strategy();
        if let Err(save_err) = guard.save_settings_to_disk() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo persistir la ruta de ADB en disco.",
                Some(save_err),
            ));
        }
    }

    Ok(AdbService::check_environment(normalized.as_deref()).await)
}

/// Lists all ADB devices currently detected and synchronizes the active selection if disconnected.
#[tauri::command]
pub async fn list_adb_devices(
    state: State<'_, AppState>,
) -> Result<AdbDevicesSnapshot, AdbServiceError> {
    let custom_path = read_custom_adb_path(&state)?;
    let devices = AdbService::list_devices(custom_path.as_deref()).await?;

    let selected_serial = {
        let mut guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo acceder al registro de sesión.",
                None,
            )
        })?;

        if let Some(ref current_serial) = guard.active_device_serial {
            let still_present = devices.iter().any(|d| &d.serial == current_serial);
            if !still_present {
                guard.active_device_serial = None;
            }
        }

        if guard.active_device_serial.is_none() {
            if let Some(first_auth) = devices.iter().find(|d| d.is_authorized) {
                guard.active_device_serial = Some(first_auth.serial.clone());
            }
        }

        guard.active_device_serial.clone()
    };

    Ok(AdbDevicesSnapshot {
        devices,
        selected_serial,
        checked_at_epoch_ms: current_epoch_ms(),
    })
}

/// Explicitly selects or clears the active Android device serial.
#[tauri::command]
pub async fn select_adb_device(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<Option<String>, AdbServiceError> {
    let validated = match serial {
        Some(raw) if !raw.trim().is_empty() => Some(validate_serial(&raw)?),
        _ => None,
    };

    let mut guard = state.registry.lock().map_err(|_| {
        AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "No se pudo registrar el dispositivo seleccionado.",
            None,
        )
    })?;

    guard.active_device_serial = validated.clone();
    Ok(validated)
}

/// Queries detailed hardware, Android version, and battery metrics for a specific device serial.
#[tauri::command]
pub async fn get_adb_device_details(
    state: State<'_, AppState>,
    serial: Option<String>,
) -> Result<AdbDeviceDetails, AdbServiceError> {
    let (custom_path, resolved_serial) = {
        let guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado de la aplicación.",
                None,
            )
        })?;
        let target_serial = serial
            .filter(|s| !s.trim().is_empty())
            .or_else(|| guard.active_device_serial.clone());
        (guard.custom_adb_path.clone(), target_serial)
    };

    let Some(target_serial) = resolved_serial else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotSelected,
            "Selecciona un dispositivo para consultar su información.",
            None,
        ));
    };

    AdbService::get_device_details(custom_path.as_deref(), &target_serial).await
}

/// Pairs with an Android device over Wi-Fi (`adb pair <endpoint> <pairing_code>`) and auto-connects.
#[tauri::command]
pub async fn pair_wireless_device(
    state: State<'_, AppState>,
    endpoint: String,
    pairing_code: String,
) -> Result<WirelessConnectionResult, AdbServiceError> {
    let custom_path = read_custom_adb_path(&state)?;
    AdbService::pair_wireless(custom_path.as_deref(), &endpoint, &pairing_code).await
}

/// Connects to an already-paired Android device over Wi-Fi (`adb connect <endpoint>`).
#[tauri::command]
pub async fn connect_wireless_device(
    state: State<'_, AppState>,
    endpoint: String,
) -> Result<WirelessConnectionResult, AdbServiceError> {
    let custom_path = read_custom_adb_path(&state)?;
    AdbService::connect_wireless(custom_path.as_deref(), &endpoint).await
}

/// Disconnects a wireless ADB device (`adb disconnect <endpoint>`) and clears active selection if matched.
#[tauri::command]
pub async fn disconnect_wireless_device(
    state: State<'_, AppState>,
    endpoint: String,
) -> Result<(), AdbServiceError> {
    let custom_path = read_custom_adb_path(&state)?;
    AdbService::disconnect_wireless(custom_path.as_deref(), &endpoint).await?;

    if let Ok(mut guard) = state.registry.lock() {
        if guard.active_device_serial.as_deref() == Some(endpoint.trim()) {
            guard.active_device_serial = None;
        }
    }

    Ok(())
}

/// Polls mDNS for an active QR pairing scan (`_adb-tls-pairing._tcp`) and automatically runs pair + connect.
#[tauri::command]
pub async fn poll_qr_pairing_session(
    state: State<'_, AppState>,
    service_name: String,
    password: String,
) -> Result<QrPairingPollResult, AdbServiceError> {
    let custom_path = read_custom_adb_path(&state)?;
    AdbService::poll_qr_pairing(custom_path.as_deref(), &service_name, &password).await
}

/// Sends a hardware or navigation keyevent (`adb -s <serial> shell input keyevent <keycode>`) to the active device.
#[tauri::command]
pub async fn send_adb_keyevent(
    state: State<'_, AppState>,
    keycode: i32,
    serial: Option<String>,
) -> Result<(), AdbServiceError> {
    let (custom_path, resolved_serial) = {
        let guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado de la aplicación.",
                None,
            )
        })?;
        let target_serial = serial
            .filter(|s| !s.trim().is_empty())
            .or_else(|| guard.active_device_serial.clone());
        (guard.custom_adb_path.clone(), target_serial)
    };

    let Some(target_serial) = resolved_serial else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotSelected,
            "Selecciona un dispositivo para enviar controles por ADB.",
            None,
        ));
    };

    AdbService::send_keyevent(custom_path.as_deref(), &target_serial, keycode).await
}

/// Executes a system UI action via ADB (`expand_notifications` or `collapse_panels`).
#[tauri::command]
pub async fn execute_adb_system_action(
    state: State<'_, AppState>,
    action: String,
    serial: Option<String>,
) -> Result<(), AdbServiceError> {
    let (custom_path, resolved_serial) = {
        let guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado de la aplicación.",
                None,
            )
        })?;
        let target_serial = serial
            .filter(|s| !s.trim().is_empty())
            .or_else(|| guard.active_device_serial.clone());
        (guard.custom_adb_path.clone(), target_serial)
    };

    let Some(target_serial) = resolved_serial else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotSelected,
            "Selecciona un dispositivo para ejecutar esta acción por ADB.",
            None,
        ));
    };

    AdbService::execute_system_action(custom_path.as_deref(), &target_serial, &action).await
}
