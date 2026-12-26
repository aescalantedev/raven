use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

/// Category of an installed Android package.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AndroidAppCategory {
    User,
    System,
}

/// Summary row for an installed Android package returned by `list_device_packages`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidPackageSummary {
    pub package_name: String,
    pub display_name: String,
    pub is_inferred_name: bool,
    pub apk_path: Option<String>,
    pub category: AndroidAppCategory,
    pub enabled: bool,
    pub brand_hint: Option<String>,
}

/// Detailed package metadata fetched on demand for a single package via `dumpsys package` + `stat`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidPackageDetails {
    pub package_name: String,
    pub display_name: String,
    pub version_name: Option<String>,
    pub version_code: Option<String>,
    pub apk_path: Option<String>,
    pub data_dir: Option<String>,
    pub category: AndroidAppCategory,
    pub enabled: bool,
    pub first_install_time: Option<String>,
    pub last_update_time: Option<String>,
    pub apk_size_bytes: Option<u64>,
    pub launcher_activity: Option<String>,
}

/// Result of an APK installation (`adb install -r`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApkInstallResult {
    pub file_name: String,
    pub file_path: String,
    pub apk_size_bytes: u64,
    pub message: String,
    pub raw_output: String,
}

/// Uninstall strategy requested by the user.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UninstallMode {
    /// Standard `adb uninstall <pkg>` (for user-installed apps or system app updates).
    Full,
    /// `adb shell pm uninstall --user 0 <pkg>` (removes package for current user 0 without root).
    CurrentUserOnly,
}

/// Result of a package uninstallation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallPackageResult {
    pub package_name: String,
    pub mode: UninstallMode,
    pub removed_for_user_only: bool,
    pub message: String,
}

/// Result of enabling or disabling a package.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageStateChangeResult {
    pub package_name: String,
    pub enabled: bool,
    pub message: String,
}

/// Validates an Android application package identifier (e.g. `com.whatsapp`, `org.mozilla.firefox`).
/// Rejects flag injection, shell metacharacters, path traversal, and malformed identifiers.
pub fn validate_package_name(raw: &str) -> Result<String, AdbServiceError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 255 {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPackageName,
            "El identificador del paquete no es válido.",
            None,
        ));
    }

    if trimmed.starts_with('-')
        || trimmed.starts_with('.')
        || trimmed.ends_with('.')
        || trimmed.contains("..")
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPackageName,
            "El identificador del paquete tiene un formato no permitido.",
            Some(format!("Paquete rechazado: {trimmed}")),
        ));
    }

    if !trimmed.contains('.') {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPackageName,
            "El identificador del paquete debe contener al menos un segmento separado por punto.",
            Some(format!("Paquete rechazado: {trimmed}")),
        ));
    }

    let valid_chars = trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_');
    if !valid_chars {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPackageName,
            "El identificador del paquete contiene caracteres inválidos.",
            Some(format!("Paquete rechazado: {trimmed}")),
        ));
    }

    Ok(trimmed.to_string())
}

/// Resolves a known commercial name and brand icon key when recognized, or derives a readable label
/// from the package identifier while flagging `is_inferred_name = true`.
pub fn resolve_display_name_and_brand(package_name: &str) -> (String, bool, Option<String>) {
    match package_name {
        "com.whatsapp" => ("WhatsApp".to_string(), false, Some("whatsapp".to_string())),
        "com.whatsapp.w4b" => (
            "WhatsApp Business".to_string(),
            false,
            Some("whatsapp".to_string()),
        ),
        "com.instagram.android" => (
            "Instagram".to_string(),
            false,
            Some("instagram".to_string()),
        ),
        "com.google.android.youtube" => ("YouTube".to_string(), false, Some("youtube".to_string())),
        "com.google.android.apps.youtube.music" => (
            "YouTube Music".to_string(),
            false,
            Some("youtube".to_string()),
        ),
        "com.spotify.music" => ("Spotify".to_string(), false, Some("spotify".to_string())),
        "com.android.chrome" => ("Chrome".to_string(), false, Some("chrome".to_string())),
        "com.android.vending" => (
            "Google Play Store".to_string(),
            false,
            Some("playstore".to_string()),
        ),
        "com.twitter.android" => (
            "X (Twitter)".to_string(),
            false,
            Some("twitter".to_string()),
        ),
        "com.snapchat.android" => ("Snapchat".to_string(), false, Some("snapchat".to_string())),
        "com.linkedin.android" => ("LinkedIn".to_string(), false, Some("linkedin".to_string())),
        "com.duckduckgo.mobile.android" => (
            "DuckDuckGo".to_string(),
            false,
            Some("duckduckgo".to_string()),
        ),
        "ai.qwenlm.chat.android" => ("Qwen".to_string(), false, Some("qwen".to_string())),
        "com.alibaba.aliexpresshd" => (
            "AliExpress".to_string(),
            false,
            Some("aliexpress".to_string()),
        ),
        "com.foxdebug.acodefree" => ("Acode".to_string(), false, Some("acode".to_string())),
        "pe.sura.afpintegraapp" => (
            "AFP Integra".to_string(),
            false,
            Some("afpintegra".to_string()),
        ),
        "com.linecorp.b612.android" => ("B612".to_string(), false, Some("b612".to_string())),
        "com.zoho.mail.admin" => (
            "Zoho Mail Admin".to_string(),
            false,
            Some("zoho".to_string()),
        ),
        "com.oneandone.ciso.mobile.app.android" => {
            ("1&1 IONOS".to_string(), false, Some("ionos".to_string()))
        }
        "com.virtunum.android" => ("Virtunum".to_string(), false, Some("virtunum".to_string())),
        "org.telegram.messenger" => ("Telegram".to_string(), false, Some("telegram".to_string())),
        "com.zhiliaoapp.musically" => ("TikTok".to_string(), false, Some("tiktok".to_string())),
        "com.facebook.katana" => ("Facebook".to_string(), false, Some("facebook".to_string())),
        "com.facebook.orca" => (
            "Messenger".to_string(),
            false,
            Some("messenger".to_string()),
        ),
        "com.netflix.mediaclient" => ("Netflix".to_string(), false, Some("netflix".to_string())),
        "com.reddit.frontpage" => ("Reddit".to_string(), false, Some("reddit".to_string())),
        "com.discord" => ("Discord".to_string(), false, Some("discord".to_string())),
        "com.pinterest" => (
            "Pinterest".to_string(),
            false,
            Some("pinterest".to_string()),
        ),
        "com.google.android.gm" => ("Gmail".to_string(), false, None),
        "com.google.android.apps.maps" => ("Google Maps".to_string(), false, None),
        "com.google.android.apps.photos" => ("Google Fotos".to_string(), false, None),
        "com.android.settings" => ("Ajustes del sistema".to_string(), false, None),
        "com.android.camera" | "com.Readmi.camera" => ("Cámara".to_string(), false, None),
        "com.miui.gallery" => ("Galería".to_string(), false, None),
        "com.miui.securitycenter" => ("Seguridad".to_string(), false, None),
        "com.android.fileexplorer" | "com.mi.android.globalFileexplorer" => {
            ("Gestor de archivos".to_string(), false, None)
        }
        _ => {
            let inferred = humanize_package_identifier(package_name);
            (inferred, true, None)
        }
    }
}

fn humanize_package_identifier(package_name: &str) -> String {
    let generic_noise = [
        "com", "org", "net", "io", "app", "apps", "android", "google", "client", "mobile", "chat",
        "phone", "release", "free", "global", "lite", "dev", "prod",
    ];
    let segments: Vec<&str> = package_name.split('.').collect();
    let meaningful: Vec<&str> = segments
        .iter()
        .copied()
        .filter(|seg| !generic_noise.contains(&seg.to_ascii_lowercase().as_str()))
        .collect();

    let chosen = if meaningful.is_empty() {
        segments.last().copied().unwrap_or(package_name)
    } else {
        meaningful.last().copied().unwrap_or(package_name)
    };

    let words: Vec<String> = chosen
        .split('_')
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                None => String::new(),
            }
        })
        .collect();

    if words.is_empty() {
        package_name.to_string()
    } else {
        words.join(" ")
    }
}

/// Parses `pm list packages -f` output.
/// Note: Android 11+ paths contain base64 `==` padding in directory names
/// (e.g. `package:/data/app/~~abc==/com.whatsapp-xyz==/base.apk=com.whatsapp`),
/// so we split on the LAST `=` (`rfind('=')`).
pub fn parse_pm_list_packages_f(
    raw_output: &str,
    category: AndroidAppCategory,
    disabled_set: &HashSet<String>,
) -> Vec<AndroidPackageSummary> {
    let mut items = Vec::new();

    for line in raw_output.lines() {
        let trimmed = line.trim();
        let Some(rest) = trimmed.strip_prefix("package:") else {
            continue;
        };

        let (apk_path, pkg_name) = match rest.rfind('=') {
            Some(idx) if idx > 0 && idx + 1 < rest.len() => {
                (Some(rest[..idx].trim().to_string()), rest[idx + 1..].trim())
            }
            _ => (None, rest.trim()),
        };

        if validate_package_name(pkg_name).is_err() {
            continue;
        }

        let (display_name, is_inferred_name, brand_hint) = resolve_display_name_and_brand(pkg_name);
        let enabled = !disabled_set.contains(pkg_name);

        items.push(AndroidPackageSummary {
            package_name: pkg_name.to_string(),
            display_name,
            is_inferred_name,
            apk_path,
            category,
            enabled,
            brand_hint,
        });
    }

    items
}

/// Parses simple `pm list packages` output (`package:com.example.app`) into a set of package names.
pub fn parse_pm_list_packages_simple(raw_output: &str) -> HashSet<String> {
    let mut set = HashSet::new();
    for line in raw_output.lines() {
        if let Some(pkg) = line.trim().strip_prefix("package:") {
            let clean = pkg.trim();
            if validate_package_name(clean).is_ok() {
                set.insert(clean.to_string());
            }
        }
    }
    set
}

/// Parses `dumpsys package <pkg>` output and optional resolved launcher activity & APK size.
pub fn parse_dumpsys_package_details(
    package_name: &str,
    dumpsys_stdout: &str,
    launcher_stdout: Option<&str>,
    apk_size_bytes: Option<u64>,
) -> AndroidPackageDetails {
    let mut version_name: Option<String> = None;
    let mut version_code: Option<String> = None;
    let mut apk_path: Option<String> = None;
    let mut data_dir: Option<String> = None;
    let mut first_install_time: Option<String> = None;
    let mut last_update_time: Option<String> = None;
    let mut is_system = false;
    let mut enabled = true;

    for raw_line in dumpsys_stdout.lines() {
        let line = raw_line.trim();

        if version_name.is_none() {
            if let Some(val) = line.strip_prefix("versionName=") {
                let clean = val.trim();
                if !clean.is_empty() && clean != "null" {
                    version_name = Some(clean.to_string());
                }
            }
        }

        if version_code.is_none() {
            if let Some(rest) = line.strip_prefix("versionCode=") {
                let code_token = rest.split_whitespace().next().unwrap_or("").trim();
                if !code_token.is_empty() {
                    version_code = Some(code_token.to_string());
                }
            }
        }

        if apk_path.is_none() {
            if let Some(val) = line.strip_prefix("codePath=") {
                let clean = val.trim();
                if !clean.is_empty() {
                    apk_path = Some(clean.to_string());
                }
            }
        }

        if data_dir.is_none() {
            if let Some(val) = line.strip_prefix("dataDir=") {
                let clean = val.trim();
                if !clean.is_empty() {
                    data_dir = Some(clean.to_string());
                }
            }
        }

        if first_install_time.is_none() {
            if let Some(val) = line.strip_prefix("firstInstallTime=") {
                let clean = val.trim();
                if !clean.is_empty() {
                    first_install_time = Some(clean.to_string());
                }
            }
        }

        if last_update_time.is_none() {
            if let Some(val) = line.strip_prefix("lastUpdateTime=") {
                let clean = val.trim();
                if !clean.is_empty() {
                    last_update_time = Some(clean.to_string());
                }
            }
        }

        if (line.starts_with("pkgFlags=[") || line.starts_with("flags=["))
            && line.contains("SYSTEM")
        {
            is_system = true;
        }

        // User 0 state line: e.g. `User 0: ... enabled=3 ...` (enabled=2 or 3 means disabled)
        if line.starts_with("User 0:") && line.contains("enabled=") {
            if let Some(idx) = line.find("enabled=") {
                let after = &line[idx + "enabled=".len()..];
                let num = after.split_whitespace().next().unwrap_or("0");
                if num == "2" || num == "3" || num == "4" {
                    enabled = false;
                }
            }
        }
    }

    if !is_system {
        if let Some(ref p) = apk_path {
            if p.starts_with("/system/")
                || p.starts_with("/product/")
                || p.starts_with("/vendor/")
                || p.starts_with("/system_ext/")
            {
                is_system = true;
            }
        }
    }

    let launcher_activity = launcher_stdout.and_then(parse_resolved_launcher_activity);
    let (display_name, _, _) = resolve_display_name_and_brand(package_name);

    AndroidPackageDetails {
        package_name: package_name.to_string(),
        display_name,
        version_name,
        version_code,
        apk_path,
        data_dir,
        category: if is_system {
            AndroidAppCategory::System
        } else {
            AndroidAppCategory::User
        },
        enabled,
        first_install_time,
        last_update_time,
        apk_size_bytes,
        launcher_activity,
    }
}

/// Extracts a component string (`com.pkg/.MainActivity`) from `cmd package resolve-activity --brief`.
pub fn parse_resolved_launcher_activity(raw: &str) -> Option<String> {
    for line in raw.lines().rev() {
        let trimmed = line.trim();
        if trimmed.is_empty()
            || trimmed.eq_ignore_ascii_case("No activity found")
            || trimmed.starts_with("priority=")
        {
            continue;
        }
        if trimmed.contains('/') && !trimmed.contains(' ') {
            return Some(trimmed.to_string());
        }
    }
    None
}

/// Evaluates `adb install -r` output and classifies real failures with actionable messages.
pub fn classify_apk_install_output(
    combined_output: &str,
    exit_code: Option<i32>,
) -> Result<(), AdbServiceError> {
    let has_success = combined_output
        .lines()
        .any(|line| line.trim().eq_ignore_ascii_case("Success"));

    if exit_code == Some(0) && has_success {
        return Ok(());
    }

    let upper = combined_output.to_uppercase();

    if upper.contains("INSTALL_FAILED_NO_MATCHING_ABIS") {
        return Err(AdbServiceError::new(
            AdbErrorCode::ApkIncompatible,
            "El archivo APK es incompatible con la arquitectura de procesador (ABI) del dispositivo.",
            Some(combined_output.trim().to_string()),
        ));
    }

    if upper.contains("INSTALL_FAILED_OLDER_SDK") || upper.contains("INSTALL_FAILED_NEWER_SDK") {
        return Err(AdbServiceError::new(
            AdbErrorCode::ApkIncompatible,
            "El APK requiere una versión de Android (SDK) incompatible con este dispositivo.",
            Some(combined_output.trim().to_string()),
        ));
    }

    if upper.contains("INSTALL_FAILED_INSUFFICIENT_STORAGE") {
        return Err(AdbServiceError::new(
            AdbErrorCode::InsufficientStorage,
            "No hay suficiente espacio de almacenamiento en el dispositivo para instalar el APK.",
            Some(combined_output.trim().to_string()),
        ));
    }

    if upper.contains("INSTALL_FAILED_UPDATE_INCOMPATIBLE")
        || upper.contains("INSTALL_PARSE_FAILED_NO_CERTIFICATES")
        || upper.contains("INSTALL_FAILED_SHARED_USER_INCOMPATIBLE")
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::SignatureMismatch,
            "Conflicto de firma digital: el APK tiene una firma distinta a la versión instalada o carece de certificado válido.",
            Some(combined_output.trim().to_string()),
        ));
    }

    if upper.contains("INSTALL_FAILED_MISSING_SPLIT") {
        return Err(AdbServiceError::new(
            AdbErrorCode::ApkIncompatible,
            "Este archivo es un APK base incompleto (Split APK) que requiere módulos adicionales.",
            Some(combined_output.trim().to_string()),
        ));
    }

    if upper.contains("INSTALL_FAILED_USER_RESTRICTED") || upper.contains("INSTALL_FAILED_ABORTED")
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::PermissionDenied,
            "La instalación por USB fue rechazada o cancelada por las restricciones de seguridad del teléfono.",
            Some(
                "En dispositivos Xiaomi/MIUI verifica que 'Instalar vía USB' esté activo en Opciones de desarrollador."
                    .to_string(),
            ),
        ));
    }

    Err(AdbServiceError::new(
        AdbErrorCode::ExecutionFailed,
        "No se pudo completar la instalación del archivo APK.",
        Some(combined_output.trim().to_string()),
    ))
}

/// Evaluates `adb uninstall` or `pm uninstall --user 0` output.
pub fn classify_uninstall_output(
    package_name: &str,
    mode: UninstallMode,
    combined_output: &str,
    exit_code: Option<i32>,
) -> Result<UninstallPackageResult, AdbServiceError> {
    let has_success = combined_output
        .lines()
        .any(|line| line.trim().eq_ignore_ascii_case("Success"));

    if exit_code == Some(0) && has_success {
        let removed_for_user_only = mode == UninstallMode::CurrentUserOnly;
        let message = if removed_for_user_only {
            format!(
                "El paquete '{package_name}' fue desinstalado para el usuario actual (User 0). Nota: si es una aplicación del sistema, la partición original permanece intacta."
            )
        } else {
            format!("La aplicación '{package_name}' se desinstaló correctamente del dispositivo.")
        };

        return Ok(UninstallPackageResult {
            package_name: package_name.to_string(),
            mode,
            removed_for_user_only,
            message,
        });
    }

    let upper = combined_output.to_uppercase();
    if upper.contains("DELETE_FAILED_INTERNAL_ERROR") || upper.contains("DELETE_FAILED_SYSTEM_APP")
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::UninstallRestricted,
            "Esta aplicación del sistema está protegida y no puede eliminarse de la partición de fábrica sin permisos root.",
            Some(
                "Puedes optar por 'Desinstalar para el usuario actual (User 0)' o deshabilitarla si el fabricante lo permite."
                    .to_string(),
            ),
        ));
    }

    if upper.contains("DELETE_FAILED_DEVICE_POLICY_MANAGER") {
        return Err(AdbServiceError::new(
            AdbErrorCode::UninstallRestricted,
            "No se puede desinstalar el paquete porque es una aplicación de administración activa del dispositivo.",
            Some(combined_output.trim().to_string()),
        ));
    }

    if upper.contains("UNKNOWN PACKAGE") || upper.contains("NOT INSTALLED FOR 0") {
        return Err(AdbServiceError::new(
            AdbErrorCode::PackageNotFound,
            format!(
                "El paquete '{package_name}' no se encuentra instalado para el usuario actual."
            ),
            Some(combined_output.trim().to_string()),
        ));
    }

    Err(AdbServiceError::new(
        AdbErrorCode::ExecutionFailed,
        format!("No se pudo desinstalar el paquete '{package_name}'."),
        Some(combined_output.trim().to_string()),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_package_names_and_rejects_injections() {
        assert_eq!(
            validate_package_name("com.whatsapp").unwrap(),
            "com.whatsapp"
        );
        assert_eq!(
            validate_package_name("org.mozilla.firefox_beta").unwrap(),
            "org.mozilla.firefox_beta"
        );

        assert!(validate_package_name("-f com.whatsapp").is_err());
        assert!(validate_package_name("com.whatsapp; rm -rf /").is_err());
        assert!(validate_package_name("nodots").is_err());
        assert!(validate_package_name("../com.test").is_err());
    }

    #[test]
    fn parses_android_11_base64_package_paths_and_disabled_flags() {
        let sample = "\
package:/data/app/~~Y29tLndoYXRzYXBw==/com.whatsapp-12345==/base.apk=com.whatsapp
package:/data/app/~~aW5zdGFncmFt==/com.instagram.android-987==/base.apk=com.instagram.android
package:/product/app/Chrome/Chrome.apk=com.android.chrome
";
        let mut disabled = HashSet::new();
        disabled.insert("com.instagram.android".to_string());

        let parsed = parse_pm_list_packages_f(sample, AndroidAppCategory::User, &disabled);
        assert_eq!(parsed.len(), 3);
        assert_eq!(parsed[0].package_name, "com.whatsapp");
        assert_eq!(parsed[0].display_name, "WhatsApp");
        assert_eq!(
            parsed[0].apk_path.as_deref(),
            Some("/data/app/~~Y29tLndoYXRzYXBw==/com.whatsapp-12345==/base.apk")
        );
        assert!(parsed[0].enabled);

        assert_eq!(parsed[1].package_name, "com.instagram.android");
        assert!(!parsed[1].enabled);
    }

    #[test]
    fn parses_dumpsys_package_details_and_launcher_activity() {
        let dumpsys = "\
Packages:
  Package [com.whatsapp] (1a2b3c):
    userId=10243
    codePath=/data/app/~~Y29t==/com.whatsapp-123==
    resourcePath=/data/app/~~Y29t==/com.whatsapp-123==
    versionCode=242078000 minSdk=21 targetSdk=34
    versionName=2.24.20.78
    pkgFlags=[ HAS_CODE ALLOW_CLEAR_USER_DATA ]
    dataDir=/data/user/0/com.whatsapp
    firstInstallTime=2025-01-12 09:30:11
    lastUpdateTime=2026-10-15 18:22:04
    User 0: ceDataInode=12345 installed=true hidden=false suspended=false distractionFlags=0 stopped=false notLaunched=false enabled=0 instant=false virtual=false
";
        let resolve_out = "priority=0 preferredOrder=0 match=0x108000 specificIndex=-1 isDefault=true\ncom.whatsapp/.Main\n";
        let details = parse_dumpsys_package_details(
            "com.whatsapp",
            dumpsys,
            Some(resolve_out),
            Some(142_606_336),
        );

        assert_eq!(details.package_name, "com.whatsapp");
        assert_eq!(details.version_name.as_deref(), Some("2.24.20.78"));
        assert_eq!(details.version_code.as_deref(), Some("242078000"));
        assert_eq!(details.category, AndroidAppCategory::User);
        assert!(details.enabled);
        assert_eq!(
            details.launcher_activity.as_deref(),
            Some("com.whatsapp/.Main")
        );
        assert_eq!(details.apk_size_bytes, Some(142_606_336));
    }

    #[test]
    fn classifies_apk_install_and_uninstall_errors_accurately() {
        let abi_err = classify_apk_install_output(
            "adb: failed to install app.apk: Failure [INSTALL_FAILED_NO_MATCHING_ABIS: Failed to extract native libraries, res=-113]",
            Some(1),
        )
        .unwrap_err();
        assert_eq!(abi_err.code, AdbErrorCode::ApkIncompatible);

        let storage_err =
            classify_apk_install_output("Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]", Some(1))
                .unwrap_err();
        assert_eq!(storage_err.code, AdbErrorCode::InsufficientStorage);

        let sys_uninstall_err = classify_uninstall_output(
            "com.android.settings",
            UninstallMode::Full,
            "Failure [DELETE_FAILED_INTERNAL_ERROR]",
            Some(1),
        )
        .unwrap_err();
        assert_eq!(sys_uninstall_err.code, AdbErrorCode::UninstallRestricted);

        let user0_ok = classify_uninstall_output(
            "com.miui.weather2",
            UninstallMode::CurrentUserOnly,
            "Success\n",
            Some(0),
        )
        .unwrap();
        assert!(user0_ok.removed_for_user_only);
    }

    #[test]
    fn resolves_brand_names_and_avoids_generic_android_name_regression() {
        let cases = [
            ("com.snapchat.android", "Snapchat", Some("snapchat")),
            ("com.twitter.android", "X (Twitter)", Some("twitter")),
            (
                "com.duckduckgo.mobile.android",
                "DuckDuckGo",
                Some("duckduckgo"),
            ),
            ("com.linkedin.android", "LinkedIn", Some("linkedin")),
            ("ai.qwenlm.chat.android", "Qwen", Some("qwen")),
            (
                "com.oneandone.ciso.mobile.app.android",
                "1&1 IONOS",
                Some("ionos"),
            ),
            ("com.foxdebug.acodefree", "Acode", Some("acode")),
            ("com.linecorp.b612.android", "B612", Some("b612")),
            ("com.virtunum.android", "Virtunum", Some("virtunum")),
            ("pe.sura.afpintegraapp", "AFP Integra", Some("afpintegra")),
        ];

        for (pkg, expected_name, expected_brand) in cases {
            let (name, is_inferred, brand) = resolve_display_name_and_brand(pkg);
            assert_ne!(
                name, "Android",
                "Package {pkg} was mistakenly named 'Android'"
            );
            assert_eq!(name, expected_name, "Mismatch for package {pkg}");
            assert!(
                !is_inferred,
                "Known brand package {pkg} should not be flagged as inferred"
            );
            assert_eq!(
                brand.as_deref(),
                expected_brand,
                "Mismatch brand for package {pkg}"
            );
        }
    }
}
