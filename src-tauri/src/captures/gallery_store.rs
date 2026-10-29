use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use crate::captures::models::MediaCaptureItem;
use crate::process::external_runner::{AdbErrorCode, AdbServiceError};

static GALLERY_LOCK: Mutex<()> = Mutex::new(());

pub struct GalleryStore;

impl GalleryStore {
    pub fn get_captures_dir() -> PathBuf {
        let base = resolve_user_dir("Pictures").unwrap_or_else(|| PathBuf::from("raven_media"));
        let dir = base.join("Raven");
        let _ = fs::create_dir_all(&dir);
        dir
    }

    pub fn get_recordings_dir() -> PathBuf {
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
        let _guard = GALLERY_LOCK.lock().unwrap();
        let items = Self::read_index_internal();
        let valid_items: Vec<MediaCaptureItem> = items
            .into_iter()
            .filter(|it| Path::new(&it.file_path).is_file())
            .collect();
        valid_items
    }

    /// Adds or updates a media capture item in the persistent store.
    pub fn save_item(item: MediaCaptureItem) {
        let _guard = GALLERY_LOCK.lock().unwrap();
        let mut items = Self::read_index_internal();
        // Remove existing if matching id
        items.retain(|it| it.id != item.id);
        items.insert(0, item);
        Self::write_index_internal(&items);
    }

    /// Deletes a capture or recording from local disk and removes it from the index.
    pub fn delete_item(id: &str) -> Result<bool, AdbServiceError> {
        let _guard = GALLERY_LOCK.lock().unwrap();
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
            let _ = std::process::Command::new("xdg-open")
                .arg(&path)
                .spawn();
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
}

fn resolve_user_dir(folder_name: &str) -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        if let Ok(profile) = std::env::var("USERPROFILE") {
            let candidate = PathBuf::from(profile).join(folder_name);
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        if let Ok(home) = std::env::var("HOME") {
            let candidate = PathBuf::from(home).join(folder_name);
            if candidate.is_dir() {
                return Some(candidate);
            }
        }
    }
    None
}
