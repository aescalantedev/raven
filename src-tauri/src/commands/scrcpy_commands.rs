use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use crate::scrcpy::server_manager::ScrcpySessionConfig;
use crate::scrcpy::session_manager::{ScrcpySessionSnapshot, ViewerInputPayload};
use crate::services::adb_parser::AdbDeviceState;
use crate::services::adb_service::AdbService;
use crate::state::app_state::AppState;
use tauri::State;
use tauri::ipc::{Channel, InvokeResponseBody};

/// Starts a native `scrcpy-server` v5.0.1 streaming and control session for the selected device,
/// streaming binary H.264 frames and session state snapshots over `on_stream`.
#[tauri::command]
pub async fn start_scrcpy_session(
    state: State<'_, AppState>,
    serial: Option<String>,
    config: Option<ScrcpySessionConfig>,
    on_stream: Channel<InvokeResponseBody>,
) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
    let (custom_adb_path, custom_server_path, resolved_serial) = {
        let guard = state.registry.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo leer el estado de la aplicación.",
                None,
            )
        })?;
        let target = serial
            .filter(|s| !s.trim().is_empty())
            .or_else(|| guard.active_device_serial.clone());
        (
            guard.custom_adb_path.clone(),
            guard.custom_scrcpy_server_path.clone(),
            target,
        )
    };

    let Some(target_serial) = resolved_serial else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotSelected,
            "Selecciona un dispositivo Android antes de iniciar la transmisión de pantalla.",
            None,
        ));
    };

    // Validate that the target device is currently connected and authorized (`device`)
    let connected_devices = AdbService::list_devices(custom_adb_path.as_deref()).await?;
    let Some(device_item) = connected_devices
        .into_iter()
        .find(|d| d.serial == target_serial)
    else {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceNotFound,
            format!("El dispositivo '{target_serial}' no se encuentra conectado."),
            None,
        ));
    };

    if device_item.state != AdbDeviceState::Device {
        return Err(AdbServiceError::new(
            AdbErrorCode::DeviceUnauthorized,
            "El dispositivo seleccionado no está autorizado o se encuentra fuera de línea.",
            Some(format!(
                "Estado actual reportado por ADB: {:?}",
                device_item.state
            )),
        ));
    }

    state
        .scrcpy_manager
        .start_session(
            &target_serial,
            config.unwrap_or_default(),
            custom_adb_path.as_deref(),
            custom_server_path.as_deref(),
            on_stream,
        )
        .await
}

/// Stops the active `scrcpy-server` session, cancels streaming tasks, and cleans up the ADB tunnel.
#[tauri::command]
pub async fn stop_scrcpy_session(
    state: State<'_, AppState>,
) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
    Ok(state.scrcpy_manager.stop_session().await)
}

/// Returns the current snapshot of the `scrcpy-server` session.
#[tauri::command]
pub async fn get_scrcpy_session_status(
    state: State<'_, AppState>,
) -> Result<ScrcpySessionSnapshot, AdbServiceError> {
    Ok(state.scrcpy_manager.get_snapshot())
}

/// Dispatches an interactive pointer, wheel, keyboard, or hardware-key input event to the active `scrcpy-server` session.
#[tauri::command]
pub async fn send_scrcpy_control(
    state: State<'_, AppState>,
    input: ViewerInputPayload,
) -> Result<(), AdbServiceError> {
    state.scrcpy_manager.send_viewer_input(input).await
}

/// Opens or focuses the floating Picture-in-Picture window for the active device screen.
#[tauri::command]
pub async fn open_pip_window(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    serial: Option<String>,
    is_landscape: Option<bool>,
) -> Result<(), AdbServiceError> {
    use tauri::{Emitter, Manager};

    let snap = state.scrcpy_manager.get_snapshot();
    let detected_landscape = if let Some(flag) = is_landscape {
        flag
    } else {
        snap.width > 0 && snap.height > 0 && snap.width > snap.height
    };

    let (win_w, win_h) = if detected_landscape {
        (680.0, 360.0)
    } else {
        (360.0, 780.0)
    };

    if let Some(window) = app.get_webview_window("pip") {
        let _ = window.set_size(tauri::LogicalSize::new(win_w, win_h));
        let _ = window.show();
        let _ = window.set_focus();
        let _ = window.set_always_on_top(true);
        let _ = app.emit("pip-window-opened", ());
        return Ok(());
    }

    let orientation_query = if detected_landscape {
        "orientation=landscape"
    } else {
        "orientation=portrait"
    };

    let query_param = match serial.as_deref() {
        Some(s) if !s.trim().is_empty() => format!("/?pip=true&serial={s}&{orientation_query}"),
        _ => format!("/?pip=true&{orientation_query}"),
    };

    let window =
        tauri::WebviewWindowBuilder::new(&app, "pip", tauri::WebviewUrl::App(query_param.into()))
            .title("Raven - Pantalla Flotante (PiP)")
            .inner_size(win_w, win_h)
            .min_inner_size(240.0, 180.0)
            .resizable(true)
            .always_on_top(true)
            .decorations(true)
            .build()
            .map_err(|err| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    format!("No se pudo inicializar la ventana PiP: {err}"),
                    None,
                )
            })?;

    // Hook on_window_event so that whenever the PiP window is destroyed (via UI, OS X, Alt+F4),
    // we stop the scrcpy session cleanly and notify the main window to resume.
    let app_clone = app.clone();
    let scrcpy_manager = state.scrcpy_manager.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            let manager = scrcpy_manager.clone();
            let app_handle = app_clone.clone();
            tauri::async_runtime::spawn(async move {
                let _ = manager.stop_session().await;
                let _ = app_handle.emit("pip-window-closed", ());
            });
        }
    });

    let _ = app.emit("pip-window-opened", ());
    Ok(())
}

/// Closes the floating Picture-in-Picture window if open.
#[tauri::command]
pub async fn close_pip_window(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<(), AdbServiceError> {
    use tauri::{Emitter, Manager};

    let _ = state.scrcpy_manager.stop_session().await;

    if let Some(window) = app.get_webview_window("pip") {
        let _ = window.close();
    }

    let _ = app.emit("pip-window-closed", ());
    Ok(())
}
