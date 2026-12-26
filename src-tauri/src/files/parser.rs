use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use serde::{Deserialize, Serialize};

/// Kind of filesystem entry on Android or local PC.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FsEntryKind {
    Directory,
    File,
    Symlink,
}

/// A single entry in an Android directory listing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidFsEntry {
    pub name: String,
    pub path: String,
    pub kind: FsEntryKind,
    pub size_bytes: Option<u64>,
    pub modified_at: Option<String>,
    pub permissions: Option<String>,
    pub symlink_target: Option<String>,
}

/// Snapshot returned when listing an Android directory.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidDirectoryListing {
    pub current_path: String,
    pub parent_path: Option<String>,
    pub entries: Vec<AndroidFsEntry>,
}

/// Detailed metadata for a single Android file or directory (`stat`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidPathMetadata {
    pub name: String,
    pub path: String,
    pub kind: FsEntryKind,
    pub size_bytes: u64,
    pub permissions: String,
    pub modified_at: Option<String>,
}

/// A single entry in a local PC directory listing.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalFsEntry {
    pub name: String,
    pub path: String,
    pub kind: FsEntryKind,
    pub size_bytes: Option<u64>,
    pub modified_at_epoch_ms: Option<u64>,
}

/// Quick-access local PC folder shortcut (Downloads, Documents, Pictures, Videos, Music).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalQuickFolder {
    pub id: String,
    pub label: String,
    pub path: String,
}

/// Snapshot returned when listing a local PC directory.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalDirectoryListing {
    pub current_path: String,
    pub parent_path: Option<String>,
    pub quick_folders: Vec<LocalQuickFolder>,
    pub entries: Vec<LocalFsEntry>,
}

/// Direction of a file transfer between PC and Android.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FileTransferDirection {
    PcToAndroid,
    AndroidToPc,
}

/// Lifecycle state of an active or completed file transfer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FileTransferState {
    Idle,
    Running,
    Completed,
    Cancelled,
    Error,
}

/// Progress snapshot emitted during or after a file transfer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileTransferProgress {
    pub transfer_id: String,
    pub direction: FileTransferDirection,
    pub file_name: String,
    pub source_path: String,
    pub destination_path: String,
    pub state: FileTransferState,
    pub progress_percent: u8,
    pub bytes_total: Option<u64>,
    pub message: String,
}

/// Protected root and system paths that must never be deleted or renamed.
const PROTECTED_ANDROID_PATHS: &[&str] = &[
    "/",
    "/system",
    "/system_ext",
    "/vendor",
    "/product",
    "/proc",
    "/dev",
    "/sys",
    "/data",
    "/data/data",
    "/sdcard",
    "/storage",
    "/storage/emulated",
    "/storage/emulated/0",
];

/// Validates and canonicalizes an Android POSIX path.
/// Rejects null bytes, control characters, and relative paths not starting with `/`.
pub fn validate_android_path(raw: &str) -> Result<String, AdbServiceError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || !trimmed.starts_with('/') {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPath,
            "La ruta de Android debe comenzar con '/'.",
            Some(format!("Ruta rechazada: {trimmed}")),
        ));
    }

    if trimmed.len() > 1024
        || trimmed.contains('\0')
        || trimmed.contains('\r')
        || trimmed.contains('\n')
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPath,
            "La ruta de Android contiene caracteres de control no permitidos.",
            None,
        ));
    }

    let mut segments: Vec<&str> = Vec::new();
    for part in trimmed.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            segments.pop();
            continue;
        }
        segments.push(part);
    }

    if segments.is_empty() {
        Ok("/".to_string())
    } else {
        Ok(format!("/{}", segments.join("/")))
    }
}

/// Validates that an Android path is safe for mutation (rename/delete) and is not a protected system or storage root.
pub fn validate_android_mutable_target(raw: &str) -> Result<String, AdbServiceError> {
    let normalized = validate_android_path(raw)?;
    if PROTECTED_ANDROID_PATHS.contains(&normalized.as_str())
        || normalized.starts_with("/system/")
        || normalized.starts_with("/vendor/")
        || normalized.starts_with("/product/")
        || normalized.starts_with("/proc/")
        || normalized.starts_with("/sys/")
        || normalized.starts_with("/dev/")
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::PermissionDenied,
            "Operación bloqueada por seguridad: no se permite modificar ni eliminar directorios críticos del sistema o la raíz del almacenamiento.",
            Some(format!("Ruta protegida: {normalized}")),
        ));
    }
    Ok(normalized)
}

/// Validates a single file or directory name (for `mkdir` or `rename`).
pub fn validate_entry_name(raw_name: &str) -> Result<String, AdbServiceError> {
    let trimmed = raw_name.trim();
    if trimmed.is_empty() || trimmed.len() > 255 || trimmed == "." || trimmed == ".." {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPath,
            "El nombre del archivo o carpeta no es válido.",
            None,
        ));
    }

    if trimmed.starts_with('-')
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains('\0')
        || trimmed.contains('\r')
        || trimmed.contains('\n')
    {
        return Err(AdbServiceError::new(
            AdbErrorCode::InvalidPath,
            "El nombre contiene caracteres reservados o separadores de ruta no permitidos.",
            Some(format!("Nombre rechazado: {trimmed}")),
        ));
    }

    Ok(trimmed.to_string())
}

/// Joins an Android parent directory and a validated child entry name.
pub fn join_android_path(parent: &str, child_name: &str) -> Result<String, AdbServiceError> {
    let valid_parent = validate_android_path(parent)?;
    let valid_child = validate_entry_name(child_name)?;
    if valid_parent == "/" {
        Ok(format!("/{valid_child}"))
    } else {
        Ok(format!("{valid_parent}/{valid_child}"))
    }
}

/// Computes the parent POSIX path of a normalized Android path.
pub fn parent_android_path(normalized_path: &str) -> Option<String> {
    if normalized_path == "/" {
        return None;
    }
    match normalized_path.rfind('/') {
        Some(0) => Some("/".to_string()),
        Some(idx) => Some(normalized_path[..idx].to_string()),
        None => None,
    }
}

/// Quotes a validated POSIX path for safe single-argument execution inside `adb shell` when needed.
pub fn posix_single_quote(validated: &str) -> String {
    format!("'{}'", validated.replace('\'', "'\\''"))
}

/// Parses `ls -la` output from Android toybox/toolbox.
/// Distinguishes permission errors and missing paths from genuinely empty directories.
pub fn parse_android_ls_la(
    current_path: &str,
    stdout: &str,
    stderr: &str,
    exit_code: Option<i32>,
) -> Result<Vec<AndroidFsEntry>, AdbServiceError> {
    let combined = format!("{stdout}\n{stderr}");
    let lower = combined.to_lowercase();

    if lower.contains("permission denied") || lower.contains("eacces") {
        // If no regular listing lines exist, report explicit PermissionDenied
        let has_valid_rows = stdout.lines().any(|l| {
            let t = l.trim();
            t.starts_with('d') || t.starts_with('-') || t.starts_with('l')
        });
        if !has_valid_rows {
            return Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                format!("Acceso restringido por Android al directorio '{current_path}'."),
                Some(
                    "Los permisos de depuración USB estándar no permiten listar directorios privados del sistema como /data/data sin root."
                        .to_string(),
                ),
            ));
        }
    }

    if lower.contains("no such file or directory") || lower.contains("not a directory") {
        return Err(AdbServiceError::new(
            AdbErrorCode::PathNotFound,
            format!("El directorio '{current_path}' no existe en el dispositivo."),
            Some(combined.trim().to_string()),
        ));
    }

    if exit_code != Some(0) && stdout.trim().is_empty() {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            format!("No se pudo consultar el directorio '{current_path}'."),
            Some(combined.trim().to_string()),
        ));
    }

    let mut entries = Vec::new();
    let base_prefix = if current_path == "/" {
        ""
    } else {
        current_path.trim_end_matches('/')
    };

    for raw_line in stdout.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with("total ") {
            continue;
        }

        if let Some(entry) = parse_single_ls_la_line(base_prefix, line) {
            if entry.name != "." && entry.name != ".." {
                entries.push(entry);
            }
        }
    }

    entries.sort_by(|a, b| {
        let a_is_dir = matches!(a.kind, FsEntryKind::Directory | FsEntryKind::Symlink);
        let b_is_dir = matches!(b.kind, FsEntryKind::Directory | FsEntryKind::Symlink);
        b_is_dir
            .cmp(&a_is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(entries)
}

fn parse_single_ls_la_line(base_prefix: &str, line: &str) -> Option<AndroidFsEntry> {
    let first_char = line.chars().next()?;
    let kind = match first_char {
        'd' => FsEntryKind::Directory,
        '-' => FsEntryKind::File,
        'l' => FsEntryKind::Symlink,
        _ => return None,
    };

    // Toybox `ls -la` format:
    // perms      links owner group [size] date       time  name [-> target]
    // drwxrwx--x 4     root  everybody 3488 2026-04-20 14:22 DCIM
    // lrwxrwxrwx 1     root  root        21 2024-01-01 00:00 sdcard -> /storage/emulated/0
    let mut iter = line.split_whitespace();
    let permissions = iter.next()?.to_string();
    let _links = iter.next()?;
    let _owner = iter.next()?;
    let _group = iter.next()?;

    // Next token is usually size (or date if device node, which we already filtered out)
    let size_or_date = iter.next()?;
    let (size_bytes, date_token, time_token) = if is_yyyy_mm_dd(size_or_date) {
        let t_tok = iter.next()?;
        (None, size_or_date, t_tok)
    } else {
        let parsed_size = size_or_date.parse::<u64>().ok();
        let d_tok = iter.next()?;
        let t_tok = iter.next()?;
        (parsed_size, d_tok, t_tok)
    };

    // Locate the exact position of `time_token` after `date_token` in the original line to preserve spaces in filenames
    let date_pos = line.find(date_token)?;
    let after_date = &line[date_pos + date_token.len()..];
    let time_pos_rel = after_date.find(time_token)?;
    let name_region = after_date[time_pos_rel + time_token.len()..].trim();

    if name_region.is_empty() {
        return None;
    }

    let (name, symlink_target) = if kind == FsEntryKind::Symlink {
        if let Some((link_name, target)) = name_region.split_once(" -> ") {
            (
                link_name.trim().to_string(),
                Some(target.trim().to_string()),
            )
        } else {
            (name_region.to_string(), None)
        }
    } else {
        (name_region.to_string(), None)
    };

    if name.is_empty() {
        return None;
    }

    let full_path = format!("{base_prefix}/{name}");
    let modified_at = Some(format!("{date_token} {time_token}"));

    Some(AndroidFsEntry {
        name,
        path: full_path,
        kind,
        size_bytes: if kind == FsEntryKind::Directory {
            None
        } else {
            size_bytes
        },
        modified_at,
        permissions: Some(permissions),
        symlink_target,
    })
}

fn is_yyyy_mm_dd(token: &str) -> bool {
    let bytes = token.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes[0..4].iter().all(|b| b.is_ascii_digit())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_and_canonicalizes_android_paths_and_blocks_protected_roots() {
        assert_eq!(
            validate_android_path("/sdcard/Download/").unwrap(),
            "/sdcard/Download"
        );
        assert_eq!(
            validate_android_path("/sdcard/Download/../DCIM/Camera").unwrap(),
            "/sdcard/DCIM/Camera"
        );
        assert_eq!(validate_android_path("/../../").unwrap(), "/");

        assert!(validate_android_path("relative/path").is_err());
        assert!(validate_android_path("/sdcard/test\0bad").is_err());

        // Protected paths cannot be deleted or renamed
        assert!(validate_android_mutable_target("/").is_err());
        assert!(validate_android_mutable_target("/system").is_err());
        assert!(validate_android_mutable_target("/system/build.prop").is_err());
        assert!(validate_android_mutable_target("/sdcard").is_err());
        assert!(validate_android_mutable_target("/storage/emulated/0").is_err());

        // User subpaths inside /sdcard are allowed
        assert_eq!(
            validate_android_mutable_target("/sdcard/Download/reporte.pdf").unwrap(),
            "/sdcard/Download/reporte.pdf"
        );
    }

    #[test]
    fn parses_ls_la_rows_including_spaces_and_symlinks() {
        let sample = "\
total 48
drwxrwx--x  6 root sdcard_rw   4096 2026-04-01 10:00 .
drwxrwx--x 18 root sdcard_rw   4096 2026-04-01 10:00 ..
drwxrwx--x  3 root sdcard_rw   3488 2026-04-20 14:22 Camera Roll
-rw-rw----  1 u0_a215 media_rw 1548290 2026-04-22 18:05 Captura de pantalla 2026.png
lrwxrwxrwx  1 root root          19 2025-01-01 00:00 sdcard0 -> /storage/emulated/0
";
        let entries = parse_android_ls_la("/sdcard/DCIM", sample, "", Some(0)).unwrap();
        assert_eq!(entries.len(), 3);

        // Directories and symlinks sorted before files
        assert_eq!(entries[0].name, "Camera Roll");
        assert_eq!(entries[0].path, "/sdcard/DCIM/Camera Roll");
        assert_eq!(entries[0].kind, FsEntryKind::Directory);

        assert_eq!(entries[1].name, "sdcard0");
        assert_eq!(entries[1].kind, FsEntryKind::Symlink);
        assert_eq!(
            entries[1].symlink_target.as_deref(),
            Some("/storage/emulated/0")
        );

        assert_eq!(entries[2].name, "Captura de pantalla 2026.png");
        assert_eq!(entries[2].kind, FsEntryKind::File);
        assert_eq!(entries[2].size_bytes, Some(1_548_290));
    }

    #[test]
    fn reports_permission_denied_instead_of_empty_list_on_restricted_paths() {
        let err = parse_android_ls_la(
            "/data/data",
            "",
            "ls: /data/data: Permission denied\n",
            Some(1),
        )
        .unwrap_err();
        assert_eq!(err.code, AdbErrorCode::PermissionDenied);
    }
}
