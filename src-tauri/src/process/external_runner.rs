use serde::{Deserialize, Serialize};
use std::env;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Supported external tools managed by Raven's native runtime.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ExternalBinaryKind {
    Adb,
    Scrcpy,
}

/// Strategy used to locate an external binary on the host machine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BinaryResolutionStrategy {
    BundledSidecar,
    SystemPath,
    CustomPath(String),
}

/// Structured error codes distinguishable by the React frontend.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdbErrorCode {
    AdbNotFound,
    InvalidAdbPath,
    InvalidSerial,
    InvalidEndpoint,
    DeviceNotSelected,
    DeviceNotFound,
    DeviceUnauthorized,
    DeviceOffline,
    PairingFailed,
    ConnectionFailed,
    CommandTimeout,
    ExecutionFailed,
    InvalidPackageName,
    PackageNotFound,
    NoLauncherActivity,
    ApkIncompatible,
    InsufficientStorage,
    SignatureMismatch,
    UninstallRestricted,
    InvalidPath,
    PathNotFound,
    PermissionDenied,
    OverwriteConflict,
    DirectoryNotEmpty,
    OperationCancelled,
}

/// Serializable error contract returned by ADB commands over Tauri IPC.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbServiceError {
    pub code: AdbErrorCode,
    pub message: String,
    pub details: Option<String>,
}

impl AdbServiceError {
    pub fn new(code: AdbErrorCode, message: impl Into<String>, details: Option<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details,
        }
    }
}

/// Captured output of a completed external process (string decoded).
#[derive(Debug, Clone)]
pub struct ProcessOutput {
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

/// Captured raw binary output of an external process (e.g. for screenshot stream).
#[derive(Debug, Clone)]
pub struct ProcessOutputBytes {
    pub exit_code: Option<i32>,
    pub stdout: Vec<u8>,
    pub stderr: String,
}

/// Summary of the external process manager readiness for diagnostics.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessSubsystemSummary {
    pub adb_strategy: BinaryResolutionStrategy,
    pub scrcpy_strategy: BinaryResolutionStrategy,
    pub active_processes: usize,
    pub execution_enabled: bool,
}

impl Default for ProcessSubsystemSummary {
    fn default() -> Self {
        Self {
            adb_strategy: BinaryResolutionStrategy::BundledSidecar,
            scrcpy_strategy: BinaryResolutionStrategy::SystemPath,
            active_processes: 0,
            execution_enabled: true,
        }
    }
}

/// Returns the platform-appropriate ADB executable filename.
pub fn adb_exe_filename() -> &'static str {
    if cfg!(target_os = "windows") {
        "adb.exe"
    } else {
        "adb"
    }
}

/// Returns the platform-appropriate Fastboot executable filename.
pub fn fastboot_exe_filename() -> &'static str {
    if cfg!(target_os = "windows") {
        "fastboot.exe"
    } else {
        "fastboot"
    }
}

/// Resolves the Fastboot executable alongside the resolved ADB binary or bundled `platform-tools/`.
pub fn resolve_fastboot_binary(bundled_or_custom_adb_path: Option<&str>) -> Option<PathBuf> {
    if let Ok((adb_path, _)) = resolve_adb_binary(bundled_or_custom_adb_path) {
        if let Some(parent) = adb_path.parent() {
            let sibling = parent.join(fastboot_exe_filename());
            if sibling.is_file() {
                return Some(sibling);
            }
        }
    }

    let dev_bundled = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("platform-tools")
        .join(fastboot_exe_filename());
    if dev_bundled.is_file() {
        return Some(dev_bundled);
    }

    find_binary_in_path("fastboot")
}

/// Resolves the ADB executable automatically, prioritizing Raven's bundled `platform-tools/adb.exe`.
pub fn resolve_adb_binary(
    bundled_or_custom_path: Option<&str>,
) -> Result<(PathBuf, BinaryResolutionStrategy), AdbServiceError> {
    // 1. Check bundled path injected by Tauri setup or custom override
    if let Some(raw_path) = bundled_or_custom_path {
        let trimmed = raw_path.trim();
        if !trimmed.is_empty() {
            let candidate = PathBuf::from(trimmed);
            if candidate.is_file() {
                return Ok((candidate, BinaryResolutionStrategy::BundledSidecar));
            }
        }
    }

    // 2. Check compile-time workspace bundled location (`src-tauri/resources/platform-tools/adb.exe`)
    let dev_bundled = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("platform-tools")
        .join(adb_exe_filename());
    if dev_bundled.is_file() {
        return Ok((dev_bundled, BinaryResolutionStrategy::BundledSidecar));
    }

    // 3. Fallback to host PATH if ever needed
    if let Some(found) = find_binary_in_path("adb") {
        return Ok((found, BinaryResolutionStrategy::SystemPath));
    }

    Err(AdbServiceError::new(
        AdbErrorCode::AdbNotFound,
        "No se pudo inicializar el motor interno de ADB.",
        Some(
            "Verifica la integridad de resources/platform-tools en la instalación de Raven."
                .to_string(),
        ),
    ))
}

/// Validates a user-provided path for the ADB executable.
pub fn validate_custom_adb_path(raw_path: &str) -> Result<PathBuf, AdbServiceError> {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidAdbPath,
            "La ruta de ADB proporcionada no es válida.",
            None,
        ));
    }

    let path = PathBuf::from(trimmed);
    if path.is_dir() {
        let nested = path.join(adb_exe_filename());
        if nested.is_file() {
            return Ok(nested);
        }
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidAdbPath,
            "La carpeta indicada no contiene el ejecutable adb.",
            Some(format!("No se encontró {}", nested.display())),
        ));
    }

    if !path.is_file() {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidAdbPath,
            "El archivo ejecutable de ADB indicado no existe.",
            Some(format!("Ruta verificada: {}", path.display())),
        ));
    }

    Ok(path)
}

fn find_binary_in_path(binary_stem: &str) -> Option<PathBuf> {
    let exe_name = if cfg!(target_os = "windows") {
        format!("{binary_stem}.exe")
    } else {
        binary_stem.to_string()
    };

    if let Some(paths_os) = env::var_os("PATH") {
        for dir in env::split_paths(&paths_os) {
            let candidate = dir.join(&exe_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }

    None
}

/// Executes ADB safely with separate arguments (never via shell) and a strict timeout.
pub async fn run_adb_command(
    adb_binary: &Path,
    args: &[&str],
    timeout_ms: u64,
) -> Result<ProcessOutput, AdbServiceError> {
    for arg in args {
        if arg.contains('\0') {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Se rechazó un argumento inválido para ADB.",
                None,
            ));
        }
    }

    let mut command = Command::new(adb_binary);
    command.args(args).kill_on_drop(true);
    command.env("ADB_MDNS_AUTO_CONNECT", "all");

    // Ensure DLLs (AdbWinApi.dll, AdbWinUsbApi.dll) in the bundled folder are always resolved
    if let Some(parent_dir) = adb_binary.parent() {
        if parent_dir.is_dir() {
            command.current_dir(parent_dir);
        }
    }

    #[cfg(target_os = "windows")]
    {
        command.creation_flags(CREATE_NO_WINDOW);
    }

    let timeout_duration = Duration::from_millis(timeout_ms);
    let output_result = tokio::time::timeout(timeout_duration, command.output()).await;

    match output_result {
        Err(_) => Err(AdbServiceError::new(
            AdbErrorCode::CommandTimeout,
            "Tiempo de espera agotado al ejecutar operación ADB.",
            Some(format!("El comando superó el límite de {} ms.", timeout_ms)),
        )),
        Ok(Err(io_err)) => {
            if io_err.kind() == std::io::ErrorKind::NotFound {
                Err(AdbServiceError::new(
                    AdbErrorCode::AdbNotFound,
                    "No se pudo encontrar el motor interno de ADB.",
                    Some(io_err.to_string()),
                ))
            } else {
                Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Error del sistema al iniciar el proceso ADB.",
                    Some(io_err.to_string()),
                ))
            }
        }
        Ok(Ok(output)) => {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Ok(ProcessOutput {
                exit_code: output.status.code(),
                stdout,
                stderr,
            })
        }
    }
}

/// Executes ADB safely with separate arguments and returns raw bytes without UTF-8 lossy conversion.
pub async fn run_adb_command_bytes(
    adb_binary: &Path,
    args: &[&str],
    timeout_ms: u64,
) -> Result<ProcessOutputBytes, AdbServiceError> {
    for arg in args {
        if arg.contains('\0') {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Se rechazó un argumento inválido para ADB.",
                None,
            ));
        }
    }

    let mut command = Command::new(adb_binary);
    command.args(args).kill_on_drop(true);
    command.env("ADB_MDNS_AUTO_CONNECT", "all");

    if let Some(parent_dir) = adb_binary.parent() {
        if parent_dir.is_dir() {
            command.current_dir(parent_dir);
        }
    }

    #[cfg(target_os = "windows")]
    {
        command.creation_flags(CREATE_NO_WINDOW);
    }

    let timeout_duration = Duration::from_millis(timeout_ms);
    let output_result = tokio::time::timeout(timeout_duration, command.output()).await;

    match output_result {
        Err(_) => Err(AdbServiceError::new(
            AdbErrorCode::CommandTimeout,
            "Tiempo de espera agotado al ejecutar operación ADB.",
            Some(format!("El comando superó el límite de {} ms.", timeout_ms)),
        )),
        Ok(Err(io_err)) => {
            if io_err.kind() == std::io::ErrorKind::NotFound {
                Err(AdbServiceError::new(
                    AdbErrorCode::AdbNotFound,
                    "No se pudo encontrar el motor interno de ADB.",
                    Some(io_err.to_string()),
                ))
            } else {
                Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Error del sistema al iniciar el proceso ADB.",
                    Some(io_err.to_string()),
                ))
            }
        }
        Ok(Ok(output)) => {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Ok(ProcessOutputBytes {
                exit_code: output.status.code(),
                stdout: output.stdout,
                stderr,
            })
        }
    }
}
