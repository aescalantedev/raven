pub mod activity;
pub mod apps;
pub mod camera;
pub mod captures;
pub mod commands;
pub mod diagnostics;
pub mod files;
pub mod process;
pub mod scrcpy;
pub mod services;
pub mod state;
pub mod terminal;
pub mod tools;

use commands::activity_commands::{
    clear_activity_logs, export_activity_logs, get_recent_activity_logs,
};
use commands::apps_commands::{
    get_device_package_details, get_device_package_icon, install_device_apk, launch_device_package,
    list_device_packages, pick_apk_file, set_device_package_enabled, uninstall_device_package,
};
use commands::camera_commands::{
    get_camera_session_status, list_device_cameras, start_camera_recording, start_camera_session,
    stop_camera_recording, stop_camera_session, take_camera_photo,
};
use commands::captures_commands::{
    delete_media_capture, get_screen_recording_status, list_media_captures, open_media_capture,
    reveal_media_capture, start_screen_recording, stop_screen_recording, take_device_screenshot,
};
use commands::device_commands::{
    connect_wireless_device, disconnect_wireless_device, execute_adb_system_action,
    get_adb_device_details, get_adb_environment_status, list_adb_devices, pair_wireless_device,
    poll_qr_pairing_session, select_adb_device, send_adb_keyevent, set_adb_custom_path,
};
use commands::diagnostics_commands::{
    dispatch_device_media_action, get_device_diagnostics, get_device_media_session,
    get_device_notifications, get_hardware_toggles_state,
};
use commands::files_commands::{
    cancel_file_transfer, create_android_directory, delete_android_entry,
    get_android_path_metadata, list_android_directory, list_local_directory, pick_upload_file,
    rename_android_entry, transfer_device_file,
};
use commands::scrcpy_commands::{
    close_pip_window, get_scrcpy_session_status, open_pip_window, send_scrcpy_control,
    start_scrcpy_session, stop_scrcpy_session,
};
use commands::system_commands::get_backend_health;
use commands::terminal_commands::execute_terminal_command;
use commands::tools_commands::{
    clean_device_junk_files, get_device_logcat, open_device_settings, optimize_device_memory,
    reboot_device_mode, reboot_fastboot_device, scan_device_media_rescue, scan_fastboot_devices,
    toggle_device_screen_lock,
};
use process::external_runner::{BinaryResolutionStrategy, adb_exe_filename};
use state::app_state::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let pic_dir = app.path().picture_dir().ok();
            let vid_dir = app.path().video_dir().ok();
            crate::captures::gallery_store::GalleryStore::init_directories(pic_dir, vid_dir);

            let config_file_path = app
                .path()
                .app_config_dir()
                .ok()
                .map(|dir| dir.join("raven-settings.json"));

            let app_state = AppState::with_config_path(config_file_path);

            // Resolve bundled platform-tools/adb.exe and scrcpy/scrcpy-server from Tauri resource_dir
            if let Ok(resource_dir) = app.path().resource_dir() {
                let adb_candidate_a = resource_dir
                    .join("resources")
                    .join("platform-tools")
                    .join(adb_exe_filename());
                let adb_candidate_b = resource_dir.join("platform-tools").join(adb_exe_filename());

                let bundled_adb = if adb_candidate_a.is_file() {
                    Some(adb_candidate_a)
                } else if adb_candidate_b.is_file() {
                    Some(adb_candidate_b)
                } else {
                    None
                };

                let scrcpy_candidate_a = resource_dir
                    .join("resources")
                    .join("scrcpy")
                    .join("scrcpy-server");
                let scrcpy_candidate_b = resource_dir.join("scrcpy").join("scrcpy-server");

                let bundled_scrcpy = if scrcpy_candidate_a.is_file() {
                    Some(scrcpy_candidate_a)
                } else if scrcpy_candidate_b.is_file() {
                    Some(scrcpy_candidate_b)
                } else {
                    None
                };

                if let Ok(mut guard) = app_state.registry.lock() {
                    if let Some(adb_path) = bundled_adb {
                        if guard.custom_adb_path.is_none() {
                            guard.custom_adb_path = Some(adb_path.to_string_lossy().to_string());
                            guard.sync_adb_strategy();
                        }
                    }
                    if let Some(scrcpy_path) = bundled_scrcpy {
                        guard.custom_scrcpy_server_path =
                            Some(scrcpy_path.to_string_lossy().to_string());
                        guard.process_summary.scrcpy_strategy =
                            BinaryResolutionStrategy::BundledSidecar;
                    }
                }
            }

            app.manage(app_state);
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_backend_health,
            get_adb_environment_status,
            set_adb_custom_path,
            list_adb_devices,
            select_adb_device,
            get_adb_device_details,
            pair_wireless_device,
            connect_wireless_device,
            disconnect_wireless_device,
            poll_qr_pairing_session,
            send_adb_keyevent,
            execute_adb_system_action,
            start_scrcpy_session,
            stop_scrcpy_session,
            get_scrcpy_session_status,
            send_scrcpy_control,
            open_pip_window,
            close_pip_window,
            list_device_packages,
            get_device_package_details,
            get_device_package_icon,
            launch_device_package,
            pick_apk_file,
            install_device_apk,
            uninstall_device_package,
            set_device_package_enabled,
            list_android_directory,
            get_android_path_metadata,
            create_android_directory,
            rename_android_entry,
            delete_android_entry,
            list_local_directory,
            pick_upload_file,
            transfer_device_file,
            cancel_file_transfer,
            take_device_screenshot,
            start_screen_recording,
            stop_screen_recording,
            get_screen_recording_status,
            list_media_captures,
            delete_media_capture,
            open_media_capture,
            reveal_media_capture,
            get_device_diagnostics,
            get_device_notifications,
            get_device_media_session,
            dispatch_device_media_action,
            get_hardware_toggles_state,
            get_recent_activity_logs,
            clear_activity_logs,
            export_activity_logs,
            execute_terminal_command,
            open_device_settings,
            reboot_device_mode,
            toggle_device_screen_lock,
            get_device_logcat,
            optimize_device_memory,
            scan_device_media_rescue,
            clean_device_junk_files,
            scan_fastboot_devices,
            reboot_fastboot_device,
            list_device_cameras,
            start_camera_session,
            stop_camera_session,
            get_camera_session_status,
            take_camera_photo,
            start_camera_recording,
            stop_camera_recording
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
