use crate::captures::models::MediaCaptureItem;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

static GALLERY_LOCK: Mutex<()> = Mutex::new(());
static INITIALIZED_CAPTURES_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);
static INITIALIZED_RECORDINGS_DIR: Mutex<Option<PathBuf>> = Mutex::new(None);

pub struct GalleryStore;

impl GalleryStore {
    /// Initializes gallery storage with platform-resolved directories from Tauri.
    pub fn init_directories(captures: Option<PathBuf>, recordings: Option<PathBuf>) {
        if let Some(c) = captures {
            let raven_c = c.join("Raven");
            let _ = fs::create_dir_all(&raven_c);
            if let Ok(mut guard) = INITIALIZED_CAPTURES_DIR.lock() {
                *guard = Some(raven_c);
            }
        }
        if let Some(r) = recordings {
            let raven_r = r.join("Raven");
            let _ = fs::create_dir_all(&raven_r);
            if let Ok(mut guard) = INITIALIZED_RECORDINGS_DIR.lock() {
                *guard = Some(raven_r);
            }
        }

        // Migrate legacy workspace raven_media if present
        Self::migrate_legacy_workspace_dir();
    }

    pub fn get_captures_dir() -> PathBuf {
        if let Ok(guard) = INITIALIZED_CAPTURES_DIR.lock() {
            if let Some(ref dir) = *guard {
                return dir.clone();
            }
        }
        let base = resolve_user_dir("Pictures")
            .unwrap_or_else(|| get_user_home_fallback().join("RavenMedia"));
        let dir = base.join("Raven");
        let _ = fs::create_dir_all(&dir);
        dir
    }

    pub fn get_recordings_dir() -> PathBuf {
        if let Ok(guard) = INITIALIZED_RECORDINGS_DIR.lock() {
            if let Some(ref dir) = *guard {
                return dir.clone();
            }
        }
        let base = resolve_user_dir("Videos").unwrap_or_else(|| Self::get_captures_dir());
        let dir = base.join("Raven");
        let _ = fs::create_dir_all(&dir);
        dir
    }

    fn get_index_path() -> PathBuf {
        Self::get_captures_dir().join("gallery_index.json")
    }

    /// Loads all media items from the persistent index, verifying their existence on disk.
    pub fn list_items() -> Vec<MediaCaptureItem> {
        let _guard = GALLERY_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let items = Self::read_index_internal();
        let valid_items: Vec<MediaCaptureItem> = items
            .into_iter()
            .filter(|it| Path::new(&it.file_path).is_file())
            .collect();
        valid_items
    }

    /// Adds or updates a media capture item in the persistent store.
    pub fn save_item(item: MediaCaptureItem) {
        let _guard = GALLERY_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let mut items = Self::read_index_internal();
        // Remove existing if matching id
        items.retain(|it| it.id != item.id);
        items.insert(0, item);
        Self::write_index_internal(&items);
    }

    /// Deletes a capture or recording from local disk and removes it from the index.
    pub fn delete_item(id: &str) -> Result<bool, AdbServiceError> {
        let _guard = GALLERY_LOCK.lock().map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo adquirir el bloqueo de la galería.",
                None,
            )
        })?;
        let mut items = Self::read_index_internal();
        let mut deleted = false;

        if let Some(pos) = items.iter().position(|it| it.id == id) {
            let item = items.remove(pos);
            let path = PathBuf::from(&item.file_path);
            if path.is_file() {
                let _ = fs::remove_file(path);
                deleted = true;
            }
            Self::write_index_internal(&items);
        }

        if deleted {
            Ok(true)
        } else {
            Err(AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                "No se encontró el elemento multimedia solicitado para eliminar.",
                Some(format!("ID de elemento: {id}")),
            ))
        }
    }

    /// Opens the media file in the system default viewer.
    pub fn open_item(id: &str) -> Result<String, AdbServiceError> {
        let items = Self::list_items();
        let item = items.into_iter().find(|it| it.id == id).ok_or_else(|| {
            AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                "El elemento seleccionado no existe en la galería.",
                None,
            )
        })?;

        let path = PathBuf::from(&item.file_path);
        if !path.is_file() {
            return Err(AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                "El archivo físico ya no existe en el disco local.",
                Some(format!("Ruta: {}", path.display())),
            ));
        }

        #[cfg(target_os = "windows")]
        {
            let path_str = path.to_string_lossy().to_string();
            let _ = std::process::Command::new("explorer")
                .arg(&path_str)
                .spawn();
        }

        #[cfg(not(target_os = "windows"))]
        {
            let _ = std::process::Command::new("xdg-open").arg(&path).spawn();
        }

        Ok(item.file_path)
    }

    /// Reveals the media file in Windows File Explorer.
    pub fn reveal_in_explorer(id: &str) -> Result<String, AdbServiceError> {
        let items = Self::list_items();
        let item = items.into_iter().find(|it| it.id == id).ok_or_else(|| {
            AdbServiceError::new(
                AdbErrorCode::PathNotFound,
                "El elemento seleccionado no existe.",
                None,
            )
        })?;

        #[cfg(target_os = "windows")]
        {
            let _ = std::process::Command::new("explorer")
                .arg(format!("/select,{}", item.file_path))
                .spawn();
        }

        Ok(item.file_path)
    }

    fn read_index_internal() -> Vec<MediaCaptureItem> {
        let path = Self::get_index_path();
        if !path.is_file() {
            return Vec::new();
        }
        if let Ok(content) = fs::read_to_string(&path) {
            serde_json::from_str(&content).unwrap_or_default()
        } else {
            Vec::new()
        }
    }

    fn write_index_internal(items: &[MediaCaptureItem]) {
        let path = Self::get_index_path();
        if let Ok(serialized) = serde_json::to_string_pretty(items) {
            let _ = fs::write(path, serialized);
        }
    }

    /// Migrates any items found in the legacy workspace relative directory (`raven_media/Raven`)
    /// into the official user Pictures directory and cleans up the legacy folder to prevent watcher restarts.
    fn migrate_legacy_workspace_dir() {
        let legacy_dir = PathBuf::from("raven_media").join("Raven");
        if !legacy_dir.is_dir() {
            return;
        }

        let target_dir = Self::get_captures_dir();
        let legacy_index = legacy_dir.join("gallery_index.json");

        if legacy_index.is_file() {
            if let Ok(content) = fs::read_to_string(&legacy_index) {
                if let Ok(legacy_items) = serde_json::from_str::<Vec<MediaCaptureItem>>(&content) {
                    for mut item in legacy_items {
                        let old_path = PathBuf::from(&item.file_path);
                        if old_path.is_file() {
                            let new_path = target_dir.join(&item.file_name);
                            if !new_path.is_file() {
                                let _ = fs::copy(&old_path, &new_path);
                            }
                            item.file_path = new_path.to_string_lossy().to_string();
                            Self::save_item(item);
                        }
                    }
                }
            }
        }

        // Clean up legacy workspace directory to stop file watchers from triggering restarts
        let _ = fs::remove_dir_all(PathBuf::from("raven_media"));
    }
}

fn get_user_home_fallback() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(profile) = std::env::var("USERPROFILE") {
            let p = PathBuf::from(profile);
            if p.is_dir() {
                return p;
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Ok(home) = std::env::var("HOME") {
            let h = PathBuf::from(home);
            if h.is_dir() {
                return h;
            }
        }
    }
    std::env::temp_dir()
}

fn resolve_user_dir(folder_name: &str) -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(profile_str) = std::env::var("USERPROFILE") {
            let profile = PathBuf::from(profile_str);
            let candidates: &[&[&str]] = match folder_name {
                "Pictures" => &[
                    &["Pictures"],
                    &["OneDrive", "Imágenes"],
                    &["OneDrive", "Pictures"],
                    &["Imágenes"],
                    &["Photos"],
                ],
                "Videos" => &[
                    &["Videos"],
                    &["OneDrive", "Vídeos"],
                    &["OneDrive", "Videos"],
                    &["Vídeos"],
                    &["Movies"],
                ],
                _ => &[&[folder_name]],
            };

            for segments in candidates {
                let mut path = profile.clone();
                for seg in *segments {
                    path.push(seg);
                }
                if path.is_dir() {
                    return Some(path);
                }
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Ok(home_str) = std::env::var("HOME") {
            let home = PathBuf::from(home_str);
            let candidate = home.join(folder_name);
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }
    None
}
