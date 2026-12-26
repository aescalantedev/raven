use crate::files::parser::{
    AndroidDirectoryListing, AndroidPathMetadata, FileTransferDirection, FileTransferProgress,
    FileTransferState, FsEntryKind, LocalDirectoryListing, LocalFsEntry, LocalQuickFolder,
    join_android_path, parent_android_path, parse_android_ls_la, posix_single_quote,
    validate_android_mutable_target, validate_android_path, validate_entry_name,
};
use crate::process::external_runner::{AdbErrorCode, AdbServiceError, run_adb_command};
use crate::services::adb_service::AdbService;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::ipc::Channel;
use tokio::process::Command;
use tokio::sync::watch;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const ADB_FS_LIST_TIMEOUT_MS: u64 = 10_000;
const ADB_FS_OP_TIMEOUT_MS: u64 = 8_000;
const ADB_FS_TRANSFER_TIMEOUT_MS: u64 = 300_000;

/// Thread-safe handle to cancel an in-flight file transfer.
#[derive(Clone, Default, Debug)]
pub struct FileTransferCancelHandle {
    cancel_tx: Arc<Mutex<Option<watch::Sender<bool>>>>,
}

impl FileTransferCancelHandle {
    pub fn register(&self) -> watch::Receiver<bool> {
        let (tx, rx) = watch::channel(false);
        if let Ok(mut guard) = self.cancel_tx.lock() {
            if let Some(prev) = guard.take() {
                let _ = prev.send(true);
            }
            *guard = Some(tx);
        }
        rx
    }

    pub fn cancel_active(&self) -> bool {
        if let Ok(mut guard) = self.cancel_tx.lock() {
            if let Some(tx) = guard.take() {
                let _ = tx.send(true);
                return true;
            }
        }
        false
    }

    pub fn clear(&self) {
        if let Ok(mut guard) = self.cancel_tx.lock() {
            *guard = None;
        }
    }
}

pub struct FilesService;

impl FilesService {
    /// Lists an accessible directory on the selected Android device.
    pub async fn list_android_directory(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_path: &str,
    ) -> Result<AndroidDirectoryListing, AdbServiceError> {
        let normalized_path = validate_android_path(raw_path)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        // Append trailing `/` so symlinks like `/sdcard` list their target directory contents
        let target_dir_for_ls = if normalized_path == "/" {
            "/".to_string()
        } else {
            format!("{normalized_path}/")
        };
        let quoted_dir = posix_single_quote(&target_dir_for_ls);

        let ls_args = [
            "-s",
            serial.as_str(),
            "shell",
            "ls",
            "-la",
            quoted_dir.as_str(),
        ];
        let out = run_adb_command(&adb_binary, &ls_args, ADB_FS_LIST_TIMEOUT_MS).await?;

        let entries =
            parse_android_ls_la(&normalized_path, &out.stdout, &out.stderr, out.exit_code)?;

        Ok(AndroidDirectoryListing {
            parent_path: parent_android_path(&normalized_path),
            current_path: normalized_path,
            entries,
        })
    }

    /// Queries detailed metadata (`stat`) for a single Android file or directory.
    pub async fn get_android_metadata(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_path: &str,
    ) -> Result<AndroidPathMetadata, AdbServiceError> {
        let normalized_path = validate_android_path(raw_path)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let quoted = posix_single_quote(&normalized_path);
        let stat_args = [
            "-s",
            serial.as_str(),
            "shell",
            "stat",
            "-c",
            "'%F|%s|%A|%y'",
            quoted.as_str(),
        ];
        let out = run_adb_command(&adb_binary, &stat_args, ADB_FS_OP_TIMEOUT_MS).await?;
        let combined = format!("{}\n{}", out.stdout, out.stderr);
        let lower = combined.to_lowercase();

        if lower.contains("permission denied") {
            return Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                format!("Permisos insuficientes para consultar '{normalized_path}'."),
                Some(combined.trim().to_string()),
            ));
        }
        if out.exit_code != Some(0) || lower.contains("no such file") {
            return Err(AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                format!("No se encontró el elemento '{normalized_path}'."),
                Some(combined.trim().to_string()),
            ));
        }

        let line = out.stdout.lines().next().unwrap_or("").trim();
        let parts: Vec<&str> = line.split('|').collect();
        let type_str = parts.first().copied().unwrap_or("").to_lowercase();
        let kind = if type_str.contains("directory") {
            FsEntryKind::Directory
        } else if type_str.contains("symbolic link") {
            FsEntryKind::Symlink
        } else {
            FsEntryKind::File
        };
        let size_bytes = parts
            .get(1)
            .and_then(|s| s.trim().parse::<u64>().ok())
            .unwrap_or(0);
        let permissions = parts.get(2).copied().unwrap_or("----------").to_string();
        let modified_at = parts
            .get(3)
            .map(|s| s.trim().split('.').next().unwrap_or(s.trim()).to_string());

        let name = normalized_path
            .rsplit('/')
            .next()
            .filter(|s| !s.is_empty())
            .unwrap_or("/")
            .to_string();

        Ok(AndroidPathMetadata {
            name,
            path: normalized_path,
            kind,
            size_bytes,
            permissions,
            modified_at,
        })
    }

    /// Creates a new directory inside `raw_parent_path` on the Android device.
    pub async fn create_android_directory(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_parent_path: &str,
        raw_folder_name: &str,
    ) -> Result<String, AdbServiceError> {
        let target_path = join_android_path(raw_parent_path, raw_folder_name)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        if Self::android_path_exists(&adb_binary, &serial, &target_path).await {
            return Err(AdbServiceError::new(
                AdbErrorCode::OverwriteConflict,
                format!("Ya existe un archivo o carpeta en '{target_path}'."),
                None,
            ));
        }

        let quoted = posix_single_quote(&target_path);
        let mkdir_args = [
            "-s",
            serial.as_str(),
            "shell",
            "mkdir",
            "-p",
            quoted.as_str(),
        ];
        let out = run_adb_command(&adb_binary, &mkdir_args, ADB_FS_OP_TIMEOUT_MS).await?;
        let combined = format!("{}\n{}", out.stdout, out.stderr);

        if out.exit_code != Some(0)
            || !Self::android_path_exists(&adb_binary, &serial, &target_path).await
        {
            return Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                format!("No se pudo crear la carpeta '{target_path}'."),
                Some(combined.trim().to_string()),
            ));
        }

        Ok(target_path)
    }

    /// Renames a file or directory inside its current parent folder on Android.
    pub async fn rename_android_entry(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_source_path: &str,
        raw_new_name: &str,
        allow_overwrite: bool,
    ) -> Result<String, AdbServiceError> {
        let source_path = validate_android_mutable_target(raw_source_path)?;
        let new_name = validate_entry_name(raw_new_name)?;
        let parent = parent_android_path(&source_path).ok_or_else(|| {
            AdbServiceError::new(
                AdbErrorCode::InvalidPath,
                "No se puede renombrar el directorio raíz.",
                None,
            )
        })?;
        let target_path = join_android_path(&parent, &new_name)?;

        if source_path == target_path {
            return Ok(target_path);
        }

        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        if !allow_overwrite && Self::android_path_exists(&adb_binary, &serial, &target_path).await {
            return Err(AdbServiceError::new(
                AdbErrorCode::OverwriteConflict,
                format!("Ya existe un elemento llamado '{new_name}' en este directorio."),
                Some(target_path),
            ));
        }

        let quoted_src = posix_single_quote(&source_path);
        let quoted_dst = posix_single_quote(&target_path);
        let mv_args = [
            "-s",
            serial.as_str(),
            "shell",
            "mv",
            quoted_src.as_str(),
            quoted_dst.as_str(),
        ];
        let out = run_adb_command(&adb_binary, &mv_args, ADB_FS_OP_TIMEOUT_MS).await?;
        let combined = format!("{}\n{}", out.stdout, out.stderr);

        if out.exit_code != Some(0)
            || !Self::android_path_exists(&adb_binary, &serial, &target_path).await
        {
            return Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                format!("No se pudo renombrar el elemento a '{new_name}'."),
                Some(combined.trim().to_string()),
            ));
        }

        Ok(target_path)
    }

    /// Deletes a single file (`rm -f`) or an empty directory (`rmdir`) on Android,
    /// verifying that the element was actually removed.
    pub async fn delete_android_entry(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_target_path: &str,
        kind: FsEntryKind,
    ) -> Result<(), AdbServiceError> {
        let target_path = validate_android_mutable_target(raw_target_path)?;
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        if !Self::android_path_exists(&adb_binary, &serial, &target_path).await {
            return Err(AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                format!("El elemento '{target_path}' ya no existe en el dispositivo."),
                None,
            ));
        }

        let quoted = posix_single_quote(&target_path);
        let out = match kind {
            FsEntryKind::Directory => {
                let args = ["-s", serial.as_str(), "shell", "rmdir", quoted.as_str()];
                run_adb_command(&adb_binary, &args, ADB_FS_OP_TIMEOUT_MS).await?
            }
            FsEntryKind::File | FsEntryKind::Symlink => {
                let args = ["-s", serial.as_str(), "shell", "rm", "-f", quoted.as_str()];
                run_adb_command(&adb_binary, &args, ADB_FS_OP_TIMEOUT_MS).await?
            }
        };

        let combined = format!("{}\n{}", out.stdout, out.stderr);
        let lower = combined.to_lowercase();

        if lower.contains("directory not empty") || lower.contains("enotempty") {
            return Err(AdbServiceError::new(
                AdbErrorCode::DirectoryNotEmpty,
                "La carpeta seleccionada no está vacía. Por seguridad solo se permite eliminar directorios vacíos.",
                Some(combined.trim().to_string()),
            ));
        }

        if out.exit_code != Some(0)
            || Self::android_path_exists(&adb_binary, &serial, &target_path).await
        {
            return Err(AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                format!("No se pudo eliminar '{target_path}' con los permisos actuales."),
                Some(combined.trim().to_string()),
            ));
        }

        Ok(())
    }

    /// Transfers a file between PC and Android (`adb push` or `adb pull`) with overwrite protection,
    /// real-time progress notifications, and cancellation support.
    pub async fn transfer_file(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        direction: FileTransferDirection,
        raw_source_path: &str,
        raw_destination_dir: &str,
        allow_overwrite: bool,
        cancel_handle: &FileTransferCancelHandle,
        on_progress: Channel<FileTransferProgress>,
    ) -> Result<FileTransferProgress, AdbServiceError> {
        let (adb_binary, serial) =
            AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

        let transfer_id = format!("xfer-{}", current_epoch_ms());

        let (file_name, source_str, dest_file_str, bytes_total, adb_subcommand) = match direction {
            FileTransferDirection::PcToAndroid => {
                let local_src = PathBuf::from(raw_source_path.trim());
                if !local_src.is_file() {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::PathNotFound,
                        "El archivo de origen en el PC no existe o es una carpeta.",
                        Some(format!("Ruta verificada: {}", local_src.display())),
                    ));
                }
                let fname = local_src
                    .file_name()
                    .and_then(|n| n.to_str())
                    .ok_or_else(|| {
                        AdbServiceError::new(
                            AdbErrorCode::InvalidPath,
                            "No se pudo determinar el nombre del archivo local.",
                            None,
                        )
                    })?
                    .to_string();

                let remote_target = join_android_path(raw_destination_dir, &fname)?;
                if !allow_overwrite
                    && Self::android_path_exists(&adb_binary, &serial, &remote_target).await
                {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::OverwriteConflict,
                        format!(
                            "El archivo '{fname}' ya existe en '{raw_destination_dir}' del dispositivo Android."
                        ),
                        Some(remote_target),
                    ));
                }

                let size = fs::metadata(&local_src).ok().map(|m| m.len());
                (
                    fname,
                    local_src.to_string_lossy().to_string(),
                    remote_target,
                    size,
                    "push",
                )
            }
            FileTransferDirection::AndroidToPc => {
                let remote_src = validate_android_path(raw_source_path)?;
                if !Self::android_path_exists(&adb_binary, &serial, &remote_src).await {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::PathNotFound,
                        format!("El archivo '{remote_src}' no existe en el dispositivo Android."),
                        None,
                    ));
                }

                let fname = remote_src
                    .rsplit('/')
                    .next()
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| {
                        AdbServiceError::new(
                            AdbErrorCode::InvalidPath,
                            "Ruta de archivo de origen inválida en Android.",
                            None,
                        )
                    })?
                    .to_string();

                let local_dir = PathBuf::from(raw_destination_dir.trim());
                if !local_dir.is_dir() {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::PathNotFound,
                        "La carpeta de destino en el PC no existe.",
                        Some(format!("Ruta verificada: {}", local_dir.display())),
                    ));
                }

                let local_target = local_dir.join(&fname);
                if !allow_overwrite && local_target.exists() {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::OverwriteConflict,
                        format!(
                            "El archivo '{fname}' ya existe en la carpeta del PC '{}'.",
                            local_dir.display()
                        ),
                        Some(local_target.to_string_lossy().to_string()),
                    ));
                }

                let meta = Self::get_android_metadata(custom_adb_path, &serial, &remote_src)
                    .await
                    .ok();
                if let Some(ref m) = meta {
                    if m.kind == FsEntryKind::Directory {
                        return Err(AdbServiceError::new(
                            AdbErrorCode::InvalidPath,
                            "Selecciona un archivo individual para transferir.",
                            None,
                        ));
                    }
                }

                (
                    fname,
                    remote_src,
                    local_target.to_string_lossy().to_string(),
                    meta.map(|m| m.size_bytes),
                    "pull",
                )
            }
        };

        let mut cancel_rx = cancel_handle.register();

        let running_progress = FileTransferProgress {
            transfer_id: transfer_id.clone(),
            direction,
            file_name: file_name.clone(),
            source_path: source_str.clone(),
            destination_path: dest_file_str.clone(),
            state: FileTransferState::Running,
            progress_percent: 15,
            bytes_total,
            message: format!("Transfiriendo '{file_name}'..."),
        };
        let _ = on_progress.send(running_progress.clone());

        let mut command = Command::new(&adb_binary);
        command
            .args([
                "-s",
                serial.as_str(),
                adb_subcommand,
                source_str.as_str(),
                dest_file_str.as_str(),
            ])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        if let Some(parent_dir) = adb_binary.parent() {
            if parent_dir.is_dir() {
                command.current_dir(parent_dir);
            }
        }

        #[cfg(target_os = "windows")]
        {
            command.creation_flags(CREATE_NO_WINDOW);
        }

        let child = command.spawn().map_err(|e| {
            cancel_handle.clear();
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo iniciar el proceso de transferencia ADB.",
                Some(e.to_string()),
            )
        })?;

        let mid_progress = FileTransferProgress {
            progress_percent: 55,
            ..running_progress.clone()
        };
        let _ = on_progress.send(mid_progress);

        let wait_fut = tokio::time::timeout(
            std::time::Duration::from_millis(ADB_FS_TRANSFER_TIMEOUT_MS),
            child.wait_with_output(),
        );

        let output_res = tokio::select! {
            _ = cancel_rx.changed() => {
                cancel_handle.clear();
                let cancelled_snap = FileTransferProgress {
                    state: FileTransferState::Cancelled,
                    progress_percent: 0,
                    message: format!("Transferencia de '{file_name}' cancelada por el usuario."),
                    ..running_progress
                };
                let _ = on_progress.send(cancelled_snap);
                return Err(AdbServiceError::new(
                    AdbErrorCode::OperationCancelled,
                    format!("La transferencia de '{file_name}' fue cancelada."),
                    None,
                ));
            }
            res = wait_fut => res,
        };

        cancel_handle.clear();

        let output = match output_res {
            Err(_) => {
                let err_snap = FileTransferProgress {
                    state: FileTransferState::Error,
                    progress_percent: 0,
                    message: "Tiempo de espera agotado durante la transferencia.".to_string(),
                    ..running_progress
                };
                let _ = on_progress.send(err_snap);
                return Err(AdbServiceError::new(
                    AdbErrorCode::CommandTimeout,
                    "La transferencia superó el tiempo máximo de espera.",
                    None,
                ));
            }
            Ok(Err(io_err)) => {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Error de E/S durante la transferencia ADB.",
                    Some(io_err.to_string()),
                ));
            }
            Ok(Ok(out)) => out,
        };

        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        let combined = format!("{stdout}\n{stderr}");

        if !output.status.success() {
            let err_snap = FileTransferProgress {
                state: FileTransferState::Error,
                progress_percent: 0,
                message: format!("Error al transferir '{file_name}'."),
                ..running_progress
            };
            let _ = on_progress.send(err_snap);

            let lower = combined.to_lowercase();
            let code = if lower.contains("no space left") {
                AdbErrorCode::InsufficientStorage
            } else if lower.contains("permission denied") || lower.contains("read-only") {
                AdbErrorCode::PermissionDenied
            } else {
                AdbErrorCode::ExecutionFailed
            };

            return Err(AdbServiceError::new(
                code,
                format!("No se pudo completar la transferencia de '{file_name}'."),
                Some(combined.trim().to_string()),
            ));
        }

        let completed_snap = FileTransferProgress {
            state: FileTransferState::Completed,
            progress_percent: 100,
            message: format!("Transferencia de '{file_name}' completada con éxito."),
            ..running_progress
        };
        let _ = on_progress.send(completed_snap.clone());

        Ok(completed_snap)
    }

    /// Lists a local PC directory and resolves standard Windows user folders (`Descargas`, `Documentos`, etc.).
    pub fn list_local_directory(
        raw_path: Option<&str>,
    ) -> Result<LocalDirectoryListing, AdbServiceError> {
        let quick_folders = Self::resolve_local_quick_folders();

        let target_dir = match raw_path.map(str::trim).filter(|s| !s.is_empty()) {
            Some(p) => PathBuf::from(p),
            None => quick_folders
                .first()
                .map(|q| PathBuf::from(&q.path))
                .or_else(|| env::var_os("USERPROFILE").map(PathBuf::from))
                .unwrap_or_else(|| PathBuf::from("C:\\")),
        };

        if !target_dir.exists() || !target_dir.is_dir() {
            return Err(AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                "La carpeta seleccionada en el PC no existe o no es accesible.",
                Some(format!("Ruta verificada: {}", target_dir.display())),
            ));
        }

        let read_dir = fs::read_dir(&target_dir).map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::PermissionDenied,
                "Permisos insuficientes para leer esta carpeta del PC.",
                Some(e.to_string()),
            )
        })?;

        let mut entries = Vec::new();
        for item_res in read_dir {
            let Ok(item) = item_res else { continue };
            let name = item.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                continue;
            }
            let path = item.path();
            let Ok(meta) = item.metadata() else { continue };

            let kind = if meta.is_dir() {
                FsEntryKind::Directory
            } else if meta.is_symlink() {
                FsEntryKind::Symlink
            } else {
                FsEntryKind::File
            };

            let modified_at_epoch_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64);

            entries.push(LocalFsEntry {
                name,
                path: path.to_string_lossy().to_string(),
                kind,
                size_bytes: if kind == FsEntryKind::File {
                    Some(meta.len())
                } else {
                    None
                },
                modified_at_epoch_ms,
            });
        }

        entries.sort_by(|a, b| {
            let a_is_dir = a.kind == FsEntryKind::Directory;
            let b_is_dir = b.kind == FsEntryKind::Directory;
            b_is_dir
                .cmp(&a_is_dir)
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });

        let parent_path = target_dir.parent().map(|p| p.to_string_lossy().to_string());

        Ok(LocalDirectoryListing {
            current_path: target_dir.to_string_lossy().to_string(),
            parent_path,
            quick_folders,
            entries,
        })
    }

    fn resolve_local_quick_folders() -> Vec<LocalQuickFolder> {
        let Some(home_os) = env::var_os("USERPROFILE").or_else(|| env::var_os("HOME")) else {
            return Vec::new();
        };
        let home = PathBuf::from(home_os);
        let candidates = [
            ("downloads", "Descargas", "Downloads"),
            ("documents", "Documentos", "Documents"),
            ("pictures", "Imágenes", "Pictures"),
            ("videos", "Vídeos", "Videos"),
            ("music", "Música", "Music"),
            ("desktop", "Escritorio", "Desktop"),
        ];

        let mut list = Vec::new();
        for (id, label, folder) in candidates {
            let candidate = home.join(folder);
            if candidate.is_dir() {
                list.push(LocalQuickFolder {
                    id: id.to_string(),
                    label: label.to_string(),
                    path: candidate.to_string_lossy().to_string(),
                });
            }
        }
        list
    }

    async fn android_path_exists(adb_binary: &Path, serial: &str, normalized_path: &str) -> bool {
        let quoted = posix_single_quote(normalized_path);
        let args = ["-s", serial, "shell", "ls", "-d", quoted.as_str()];
        match run_adb_command(adb_binary, &args, 4_000).await {
            Ok(out) => {
                out.exit_code == Some(0) && !out.stderr.to_lowercase().contains("no such file")
            }
            Err(_) => false,
        }
    }

    /// Opens a native Windows file selector dialog (`OpenFileDialog`) and returns the chosen path.
    pub async fn pick_local_file_dialog(
        title: &str,
        filter: &str,
    ) -> Result<Option<String>, AdbServiceError> {
        let safe_title = title.replace('\'', "");
        let safe_filter = filter.replace('\'', "");
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $dlg = New-Object System.Windows.Forms.OpenFileDialog; \
             $dlg.Title = '{safe_title}'; \
             $dlg.Filter = '{safe_filter}'; \
             if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ \
                 [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; \
                 Write-Output $dlg.FileName \
             }}"
        );

        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-STA", "-Command", &script])
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        #[cfg(target_os = "windows")]
        {
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let output = cmd.output().await.map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo abrir el selector de archivos de Windows.",
                Some(e.to_string()),
            )
        })?;

        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if selected.is_empty() {
            Ok(None)
        } else {
            Ok(Some(selected))
        }
    }
}

fn current_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}
