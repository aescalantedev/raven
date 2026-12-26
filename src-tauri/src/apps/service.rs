use crate::apps::parser::{
    AndroidAppCategory, AndroidPackageDetails, AndroidPackageSummary, ApkInstallResult,
    PackageStateChangeResult, UninstallMode, UninstallPackageResult, classify_apk_install_output,
    classify_uninstall_output, parse_dumpsys_package_details, parse_pm_list_packages_f,
    parse_pm_list_packages_simple, parse_resolved_launcher_activity, validate_package_name,
};
use crate::process::external_runner::{AdbErrorCode, AdbServiceError, run_adb_command};
use crate::services::adb_service::AdbService;
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

const ADB_APPS_LIST_TIMEOUT_MS: u64 = 12_000;
const ADB_APPS_DETAIL_TIMEOUT_MS: u64 = 8_000;
const ADB_APPS_INSTALL_TIMEOUT_MS: u64 = 120_000;
const ADB_APPS_ACTION_TIMEOUT_MS: u64 = 15_000;

pub struct AppsService;

impl AppsService {
    /// Lists all installed user and system packages on the selected Android device.
    pub async fn list_packages(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
    ) -> Result<Vec<AndroidPackageSummary>, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // 1. Disabled packages set (`pm list packages -d`)
        let disabled_args = [
            "-s",
            serial.as_str(),
            "shell",
            "pm",
            "list",
            "packages",
            "-d",
        ];
        let disabled_set =
            match run_adb_command(&adb_binary, &disabled_args, ADB_APPS_DETAIL_TIMEOUT_MS).await {
                Ok(out) if out.exit_code == Some(0) => parse_pm_list_packages_simple(&out.stdout),
                _ => Default::default(),
            };

        // 2. Third-party user packages (`pm list packages -f -3`)
        let user_args = [
            "-s",
            serial.as_str(),
            "shell",
            "pm",
            "list",
            "packages",
            "-f",
            "-3",
        ];
        let user_out = run_adb_command(&adb_binary, &user_args, ADB_APPS_LIST_TIMEOUT_MS).await?;
        if user_out.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo consultar la lista de aplicaciones de usuario en el dispositivo.",
                Some(user_out.stderr.trim().to_string()),
            ));
        }

        // 3. System packages (`pm list packages -f -s`)
        let sys_args = [
            "-s",
            serial.as_str(),
            "shell",
            "pm",
            "list",
            "packages",
            "-f",
            "-s",
        ];
        let sys_out = run_adb_command(&adb_binary, &sys_args, ADB_APPS_LIST_TIMEOUT_MS).await?;

        let mut merged: HashMap<String, AndroidPackageSummary> = HashMap::new();

        if sys_out.exit_code == Some(0) {
            for item in
                parse_pm_list_packages_f(&sys_out.stdout, AndroidAppCategory::System, &disabled_set)
            {
                merged.insert(item.package_name.clone(), item);
            }
        }

        // User packages take precedence if a system app has been updated into `/data/app` and reported in `-3`
        for item in
            parse_pm_list_packages_f(&user_out.stdout, AndroidAppCategory::User, &disabled_set)
        {
            merged.insert(item.package_name.clone(), item);
        }

        let mut list: Vec<AndroidPackageSummary> = merged.into_values().collect();
        list.sort_by(|a, b| {
            a.display_name
                .to_lowercase()
                .cmp(&b.display_name.to_lowercase())
                .then_with(|| a.package_name.cmp(&b.package_name))
        });

        Ok(list)
    }

    /// Queries detailed metadata for a single package on demand.
    pub async fn get_package_details(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_package_name: &str,
    ) -> Result<AndroidPackageDetails, AdbServiceError> {
        let package_name = validate_package_name(raw_package_name)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let dumpsys_args = [
            "-s",
            serial.as_str(),
            "shell",
            "dumpsys",
            "package",
            package_name.as_str(),
        ];
        let dumpsys_out =
            run_adb_command(&adb_binary, &dumpsys_args, ADB_APPS_DETAIL_TIMEOUT_MS).await?;

        if dumpsys_out.exit_code != Some(0)
            || dumpsys_out.stdout.contains("Unable to find package:")
        {
            return Err(AdbServiceError::new(
                AdbErrorCode::PackageNotFound,
                format!("No se encontró información para el paquete '{package_name}'."),
                Some(dumpsys_out.stderr.trim().to_string()),
            ));
        }

        // Resolve launcher activity if available
        let resolve_args = [
            "-s",
            serial.as_str(),
            "shell",
            "cmd",
            "package",
            "resolve-activity",
            "--brief",
            "-c",
            "android.intent.category.LAUNCHER",
            package_name.as_str(),
        ];
        let resolve_out = run_adb_command(&adb_binary, &resolve_args, ADB_APPS_DETAIL_TIMEOUT_MS)
            .await
            .ok();

        let mut details = parse_dumpsys_package_details(
            &package_name,
            &dumpsys_out.stdout,
            resolve_out.as_ref().map(|o| o.stdout.as_str()),
            None,
        );

        // Attempt to compute APK size on demand if `apk_path` is known
        if let Some(ref code_path) = details.apk_path {
            let base_apk_candidate = if code_path.ends_with(".apk") {
                code_path.clone()
            } else {
                format!("{}/base.apk", code_path.trim_end_matches('/'))
            };

            let stat_args = [
                "-s",
                serial.as_str(),
                "shell",
                "stat",
                "-c",
                "%s",
                base_apk_candidate.as_str(),
            ];
            if let Ok(stat_out) = run_adb_command(&adb_binary, &stat_args, 3_500).await {
                if stat_out.exit_code == Some(0) {
                    if let Ok(bytes) = stat_out.stdout.trim().parse::<u64>() {
                        if bytes > 0 {
                            details.apk_size_bytes = Some(bytes);
                        }
                    }
                }
            }
        }

        Ok(details)
    }

    /// Launches an application on the selected device if it exposes a compatible launcher activity.
    pub async fn launch_package(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_package_name: &str,
    ) -> Result<String, AdbServiceError> {
        let package_name = validate_package_name(raw_package_name)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // 1. Resolve explicit MAIN/LAUNCHER activity first
        let resolve_args = [
            "-s",
            serial.as_str(),
            "shell",
            "cmd",
            "package",
            "resolve-activity",
            "--brief",
            "-c",
            "android.intent.category.LAUNCHER",
            package_name.as_str(),
        ];

        if let Ok(resolve_out) =
            run_adb_command(&adb_binary, &resolve_args, ADB_APPS_DETAIL_TIMEOUT_MS).await
        {
            if let Some(component) = parse_resolved_launcher_activity(&resolve_out.stdout) {
                let start_args = [
                    "-s",
                    serial.as_str(),
                    "shell",
                    "am",
                    "start",
                    "-n",
                    component.as_str(),
                ];
                let start_out =
                    run_adb_command(&adb_binary, &start_args, ADB_APPS_DETAIL_TIMEOUT_MS).await?;
                let combined = format!("{}\n{}", start_out.stdout, start_out.stderr);
                if start_out.exit_code == Some(0)
                    && !combined.contains("Error:")
                    && !combined.contains("SecurityException")
                {
                    return Ok(format!(
                        "Aplicación '{package_name}' iniciada en el dispositivo ({component})."
                    ));
                }
            }
        }

        // 2. Fallback to `monkey` launcher intent
        let monkey_args = [
            "-s",
            serial.as_str(),
            "shell",
            "monkey",
            "-p",
            package_name.as_str(),
            "-c",
            "android.intent.category.LAUNCHER",
            "1",
        ];
        let monkey_out =
            run_adb_command(&adb_binary, &monkey_args, ADB_APPS_DETAIL_TIMEOUT_MS).await?;
        let combined = format!("{}\n{}", monkey_out.stdout, monkey_out.stderr);

        if combined.contains("No activities found to run")
            || combined.contains("monkey aborted")
            || monkey_out.exit_code != Some(0)
        {
            return Err(AdbServiceError::new(
                AdbErrorCode::NoLauncherActivity,
                format!(
                    "El paquete '{package_name}' no dispone de una actividad de inicio (Launcher) accesible."
                ),
                Some(
                    "Es posible que se trate de un servicio en segundo plano, biblioteca o componente interno del sistema."
                        .to_string(),
                ),
            ));
        }

        Ok(format!(
            "Aplicación '{package_name}' iniciada en el dispositivo."
        ))
    }

    /// Validates and installs a local `.apk` file onto the selected Android device.
    pub async fn install_apk(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_apk_path: &str,
    ) -> Result<ApkInstallResult, AdbServiceError> {
        let trimmed_path = raw_apk_path.trim();
        if trimmed_path.is_empty() || trimmed_path.contains('\0') {
            return Err(AdbServiceError::new(
                AdbErrorCode::InvalidPath,
                "La ruta del archivo APK proporcionada está vacía o no es válida.",
                None,
            ));
        }

        let path = PathBuf::from(trimmed_path);
        if !path.is_file() {
            return Err(AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                "El archivo APK seleccionado no existe o no es accesible en el PC.",
                Some(format!("Ruta verificada: {}", path.display())),
            ));
        }

        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();

        if ext == "apks" || ext == "xapk" || ext == "apkm" {
            return Err(AdbServiceError::new(
                AdbErrorCode::ApkIncompatible,
                "Los paquetes divididos (.apks / .xapk / .apkm) requieren instalación múltiple (install-multiple).",
                Some(
                    "En esta versión selecciona un archivo .apk estándar compatible con la arquitectura del dispositivo."
                        .to_string(),
                ),
            ));
        }

        if ext != "apk" {
            return Err(AdbServiceError::new(
                AdbErrorCode::InvalidPath,
                "El archivo seleccionado no tiene extensión .apk.",
                Some(format!("Archivo seleccionado: {}", path.display())),
            ));
        }

        let metadata = fs::metadata(&path).map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::InvalidPath,
                "No se pudieron leer los metadatos del archivo APK local.",
                Some(e.to_string()),
            )
        })?;
        let apk_size_bytes = metadata.len();
        if apk_size_bytes == 0 {
            return Err(AdbServiceError::new(
                AdbErrorCode::ApkIncompatible,
                "El archivo APK seleccionado está vacío (0 bytes).",
                None,
            ));
        }

        let file_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("app.apk")
            .to_string();

        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let path_str = path.to_string_lossy().to_string();
        let install_args = ["-s", serial.as_str(), "install", "-r", path_str.as_str()];
        let output =
            run_adb_command(&adb_binary, &install_args, ADB_APPS_INSTALL_TIMEOUT_MS).await?;

        let combined = format!("{}\n{}", output.stdout, output.stderr);
        classify_apk_install_output(&combined, output.exit_code)?;

        Ok(ApkInstallResult {
            file_name: file_name.clone(),
            file_path: path_str,
            apk_size_bytes,
            message: format!(
                "El archivo '{file_name}' se instaló correctamente en el dispositivo."
            ),
            raw_output: combined.trim().to_string(),
        })
    }

    /// Uninstalls a package completely (`Full`) or for User 0 (`CurrentUserOnly`).
    pub async fn uninstall_package(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_package_name: &str,
        mode: UninstallMode,
    ) -> Result<UninstallPackageResult, AdbServiceError> {
        let package_name = validate_package_name(raw_package_name)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let output = match mode {
            UninstallMode::Full => {
                let args = ["-s", serial.as_str(), "uninstall", package_name.as_str()];
                run_adb_command(&adb_binary, &args, ADB_APPS_ACTION_TIMEOUT_MS).await?
            }
            UninstallMode::CurrentUserOnly => {
                let args = [
                    "-s",
                    serial.as_str(),
                    "shell",
                    "pm",
                    "uninstall",
                    "--user",
                    "0",
                    package_name.as_str(),
                ];
                run_adb_command(&adb_binary, &args, ADB_APPS_ACTION_TIMEOUT_MS).await?
            }
        };

        let combined = format!("{}\n{}", output.stdout, output.stderr);
        classify_uninstall_output(&package_name, mode, &combined, output.exit_code)
    }

    /// Enables or disables (`disable-user --user 0`) a package on the selected device.
    pub async fn set_package_enabled(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_package_name: &str,
        enabled: bool,
    ) -> Result<PackageStateChangeResult, AdbServiceError> {
        let package_name = validate_package_name(raw_package_name)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let output = if enabled {
            let args = [
                "-s",
                serial.as_str(),
                "shell",
                "pm",
                "enable",
                package_name.as_str(),
            ];
            run_adb_command(&adb_binary, &args, ADB_APPS_ACTION_TIMEOUT_MS).await?
        } else {
            let args = [
                "-s",
                serial.as_str(),
                "shell",
                "pm",
                "disable-user",
                "--user",
                "0",
                package_name.as_str(),
            ];
            run_adb_command(&adb_binary, &args, ADB_APPS_ACTION_TIMEOUT_MS).await?
        };

        let combined = format!("{}\n{}", output.stdout, output.stderr);
        let lower = combined.to_lowercase();

        if output.exit_code != Some(0)
            || lower.contains("securityexception")
            || lower.contains("cannot disable")
            || lower.contains("failed")
        {
            return Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                format!(
                    "Android no permitió {} el paquete '{package_name}' con los permisos actuales.",
                    if enabled { "habilitar" } else { "deshabilitar" }
                ),
                Some(combined.trim().to_string()),
            ));
        }

        let state_label = if enabled {
            "habilitado"
        } else {
            "deshabilitado para el usuario actual"
        };

        Ok(PackageStateChangeResult {
            package_name: package_name.clone(),
            enabled,
            message: format!("El paquete '{package_name}' ha sido {state_label}."),
        })
    }

    /// Extracts and encodes the application icon (PNG or WebP) from the package APK on the device as a data URL.
    pub async fn get_package_icon(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_package_name: &str,
    ) -> Result<Option<String>, AdbServiceError> {
        let package_name = validate_package_name(raw_package_name)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // 1. Resolve APK paths for the package via `pm path <pkg>`
        let path_args = [
            "-s",
            serial.as_str(),
            "shell",
            "pm",
            "path",
            package_name.as_str(),
        ];
        let path_out =
            match run_adb_command(&adb_binary, &path_args, ADB_APPS_DETAIL_TIMEOUT_MS).await {
                Ok(out) if out.exit_code == Some(0) => out,
                _ => return Ok(None),
            };

        let mut apk_paths = Vec::new();
        for line in path_out.stdout.lines() {
            let trimmed = line.trim();
            if let Some(path) = trimmed.strip_prefix("package:") {
                let clean = path.trim();
                if !clean.is_empty() {
                    apk_paths.push(clean.to_string());
                }
            }
        }

        if apk_paths.is_empty() {
            return Ok(None);
        }

        // Sort APKs: prioritize high-density splits (xxhdpi, xhdpi), then base.apk, then others
        apk_paths.sort_by_key(|p| {
            if p.contains("xxxhdpi") {
                0
            } else if p.contains("xxhdpi") {
                1
            } else if p.contains("xhdpi") {
                2
            } else if p.contains("hdpi") {
                3
            } else if p.ends_with("base.apk") {
                4
            } else {
                5
            }
        });

        // 2. Search for the best raster icon entry across candidate APKs
        for apk_path in &apk_paths {
            let list_args = [
                "-s",
                serial.as_str(),
                "shell",
                "unzip",
                "-l",
                apk_path.as_str(),
            ];
            let list_out = match run_adb_command(&adb_binary, &list_args, 6_000).await {
                Ok(out) if out.exit_code == Some(0) => out,
                _ => continue,
            };

            let mut candidates: Vec<String> = Vec::new();
            for line in list_out.stdout.lines() {
                let parts: Vec<&str> = line.split_whitespace().collect();
                if parts.len() >= 4 {
                    let entry_name = parts[3..].join(" ");
                    let lower = entry_name.to_ascii_lowercase();
                    if (lower.ends_with(".png") || lower.ends_with(".webp"))
                        && !lower.ends_with(".9.png")
                        && !lower.contains("notification")
                        && !lower.contains("badge")
                        && !lower.contains("ic_action")
                        && !lower.contains("status_bar")
                    {
                        if lower.contains("ic_launcher")
                            || lower.contains("app_icon")
                            || lower.contains("icon")
                        {
                            candidates.push(entry_name);
                        }
                    }
                }
            }

            if candidates.is_empty() {
                continue;
            }

            // Score candidate entries:
            // Highest: ic_launcher_round or ic_launcher with xxxhdpi/xxhdpi
            candidates.sort_by_key(|c| {
                let lower = c.to_ascii_lowercase();
                let mut score: i32 = 0;
                if lower.contains("ic_launcher_round") {
                    score += 100;
                } else if lower.contains("ic_launcher") {
                    score += 80;
                } else if lower.contains("app_icon") {
                    score += 60;
                } else if lower.contains("icon") {
                    score += 40;
                }

                if lower.contains("xxxhdpi") {
                    score += 25;
                } else if lower.contains("xxhdpi") {
                    score += 20;
                } else if lower.contains("xhdpi") {
                    score += 15;
                } else if lower.contains("hdpi") {
                    score += 10;
                }

                if lower.contains("foreground") {
                    score -= 10;
                }

                -score // Reverse for descending sort
            });

            if let Some(best_entry) = candidates.first() {
                let cmd_str = format!("unzip -p '{apk_path}' '{best_entry}' | base64");
                let extract_args = [
                    "-s",
                    serial.as_str(),
                    "exec-out",
                    "sh",
                    "-c",
                    cmd_str.as_str(),
                ];
                if let Ok(extract_out) = run_adb_command(&adb_binary, &extract_args, 8_000).await {
                    if extract_out.exit_code == Some(0) {
                        let clean_b64: String = extract_out
                            .stdout
                            .chars()
                            .filter(|c| !c.is_whitespace())
                            .collect();
                        if clean_b64.len() > 64 {
                            let mime = if best_entry.to_ascii_lowercase().ends_with(".webp") {
                                "image/webp"
                            } else {
                                "image/png"
                            };
                            return Ok(Some(format!("data:{mime};base64,{clean_b64}")));
                        }
                    }
                }
            }
        }

        Ok(None)
    }
}
