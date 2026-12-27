use crate::activity::logger::ActivityLogger;
use crate::process::external_runner::{
    AdbErrorCode, AdbServiceError, resolve_adb_binary, run_adb_command,
};
use crate::services::adb_parser::validate_serial;
use crate::services::adb_service::current_epoch_ms;
use serde::{Deserialize, Serialize};

const MEDIA_QUERY_TIMEOUT_MS: u64 = 5_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceMediaSessionSnapshot {
    pub has_active_session: bool,
    pub package_name: Option<String>,
    pub app_label: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub playback_state: String,
    pub fetched_at_epoch_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwareTogglesState {
    pub wifi_enabled: bool,
    pub bluetooth_enabled: bool,
    pub dnd_enabled: bool,
}

fn friendly_media_app_label(pkg: &str) -> String {
    match pkg {
        "com.spotify.music" => "Spotify".to_string(),
        "com.google.android.apps.youtube.music" => "YouTube Music".to_string(),
        "com.google.android.youtube" => "YouTube".to_string(),
        "com.apple.android.music" => "Apple Music".to_string(),
        "com.amazon.mp3" => "Amazon Music".to_string(),
        "com.soundcloud.android" => "SoundCloud".to_string(),
        "com.netflix.mediaclient" => "Netflix".to_string(),
        "org.videolan.vlc" => "VLC".to_string(),
        _ => {
            let last = pkg.rsplit('.').next().unwrap_or(pkg);
            let mut chars = last.chars();
            match chars.next() {
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                None => pkg.to_string(),
            }
        }
    }
}

fn map_playback_state_code(code: &str) -> &'static str {
    match code.trim() {
        "3" | "6" => "playing",
        "2" => "paused",
        "1" | "0" => "stopped",
        _ => "unknown",
    }
}

/// Parses `adb shell dumpsys media_session` output into a structured media snapshot.
pub fn parse_dumpsys_media_session(raw: &str) -> DeviceMediaSessionSnapshot {
    let mut best_pkg: Option<String> = None;
    let mut best_state = "stopped".to_string();
    let mut best_title = String::new();
    let mut best_artist = String::new();
    let mut best_album = String::new();

    let mut cur_pkg: Option<String> = None;
    let mut cur_active = false;
    let mut cur_state = "unknown".to_string();
    let mut cur_title = String::new();
    let mut cur_artist = String::new();
    let mut cur_album = String::new();

    let commit_candidate = |pkg_opt: &mut Option<String>,
                            active: &mut bool,
                            state: &mut String,
                            title: &mut String,
                            artist: &mut String,
                            album: &mut String,
                            out_pkg: &mut Option<String>,
                            out_state: &mut String,
                            out_title: &mut String,
                            out_artist: &mut String,
                            out_album: &mut String| {
        if let Some(pkg) = pkg_opt.take() {
            let has_meta = !title.is_empty() || !artist.is_empty();
            let is_playing = state == "playing";
            let should_take = (*active && (has_meta || is_playing))
                || (out_pkg.is_none() && has_meta)
                || (is_playing && out_state != "playing");

            if should_take {
                *out_pkg = Some(pkg);
                *out_state = state.clone();
                *out_title = title.clone();
                *out_artist = artist.clone();
                *out_album = album.clone();
            }
        }
        *active = false;
        *state = "unknown".to_string();
        title.clear();
        artist.clear();
        album.clear();
    };

    for line in raw.lines() {
        let trimmed = line.trim();

        if trimmed.starts_with("package=") && !trimmed.contains("MediaSessionService") {
            commit_candidate(
                &mut cur_pkg,
                &mut cur_active,
                &mut cur_state,
                &mut cur_title,
                &mut cur_artist,
                &mut cur_album,
                &mut best_pkg,
                &mut best_state,
                &mut best_title,
                &mut best_artist,
                &mut best_album,
            );
            let pkg = trimmed
                .trim_start_matches("package=")
                .split_whitespace()
                .next()
                .unwrap_or("")
                .to_string();
            if !pkg.is_empty() {
                cur_pkg = Some(pkg);
            }
            continue;
        }

        if cur_pkg.is_none() {
            continue;
        }

        if trimmed.contains("active=true") {
            cur_active = true;
        }

        if let Some(idx) = trimmed.find("PlaybackState {state=") {
            let rest = &trimmed[idx + "PlaybackState {state=".len()..];
            let code_raw = rest
                .split(|c: char| !c.is_ascii_digit())
                .next()
                .unwrap_or("");
            if !code_raw.is_empty() {
                cur_state = map_playback_state_code(code_raw).to_string();
            } else if rest.to_ascii_uppercase().starts_with("PLAYING") {
                cur_state = "playing".to_string();
            } else if rest.to_ascii_uppercase().starts_with("PAUSED") {
                cur_state = "paused".to_string();
            }
        }

        if let Some(idx) = trimmed.find("description=") {
            let desc = trimmed[idx + "description=".len()..].trim();
            if !desc.is_empty() && desc != "null" {
                let parts: Vec<&str> = desc.split(',').map(|s| s.trim()).collect();
                if let Some(t) = parts.first() {
                    if !t.is_empty() && *t != "null" && cur_title.is_empty() {
                        cur_title = (*t).to_string();
                    }
                }
                if let Some(a) = parts.get(1) {
                    if !a.is_empty() && *a != "null" && cur_artist.is_empty() {
                        cur_artist = (*a).to_string();
                    }
                }
                if let Some(al) = parts.get(2) {
                    if !al.is_empty() && *al != "null" && cur_album.is_empty() {
                        cur_album = (*al).to_string();
                    }
                }
            }
        }
    }

    commit_candidate(
        &mut cur_pkg,
        &mut cur_active,
        &mut cur_state,
        &mut cur_title,
        &mut cur_artist,
        &mut cur_album,
        &mut best_pkg,
        &mut best_state,
        &mut best_title,
        &mut best_artist,
        &mut best_album,
    );

    let has_active_session =
        best_pkg.is_some() && (!best_title.is_empty() || best_state == "playing");
    let app_label = best_pkg
        .as_deref()
        .map(friendly_media_app_label)
        .unwrap_or_else(|| "Media Android".to_string());

    DeviceMediaSessionSnapshot {
        has_active_session,
        package_name: best_pkg,
        app_label,
        title: best_title,
        artist: best_artist,
        album: best_album,
        playback_state: best_state,
        fetched_at_epoch_ms: current_epoch_ms(),
    }
}

pub async fn fetch_device_media_session(
    custom_adb: Option<&str>,
    raw_serial: &str,
) -> Result<DeviceMediaSessionSnapshot, AdbServiceError> {
    let serial = validate_serial(raw_serial)?;
    let (binary_path, _) = resolve_adb_binary(custom_adb)?;
    let args = ["-s", serial.as_str(), "shell", "dumpsys", "media_session"];
    let out = run_adb_command(&binary_path, &args, MEDIA_QUERY_TIMEOUT_MS).await?;
    Ok(parse_dumpsys_media_session(&out.stdout))
}

pub async fn dispatch_media_action(
    custom_adb: Option<&str>,
    raw_serial: &str,
    action: &str,
) -> Result<(), AdbServiceError> {
    let serial = validate_serial(raw_serial)?;
    let (binary_path, _) = resolve_adb_binary(custom_adb)?;

    let (dispatch_arg, keycode_fallback) = match action {
        "play" => ("play", "126"),
        "pause" => ("pause", "127"),
        "play_pause" => ("play-pause", "85"),
        "next" => ("next", "87"),
        "previous" => ("previous", "88"),
        _ => {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                format!("Acción multimedia no soportada: {action}"),
                None,
            ));
        }
    };

    let args = [
        "-s",
        serial.as_str(),
        "shell",
        "cmd",
        "media_session",
        "dispatch",
        dispatch_arg,
    ];
    let out = run_adb_command(&binary_path, &args, MEDIA_QUERY_TIMEOUT_MS).await?;

    if out.exit_code != Some(0) {
        let fallback_args = [
            "-s",
            serial.as_str(),
            "shell",
            "input",
            "keyevent",
            keycode_fallback,
        ];
        run_adb_command(&binary_path, &fallback_args, MEDIA_QUERY_TIMEOUT_MS).await?;
    }

    ActivityLogger::log(
        "adb_command",
        format!("Control multimedia: {action}"),
        format!("Dispositivo: {serial}"),
        Some(serial),
        "success",
    );

    Ok(())
}

fn parse_bluetooth_manager_enabled(raw: &str) -> Option<bool> {
    // Only inspect the top summary section of `dumpsys bluetooth_manager`
    for line in raw.lines().take(30) {
        let trimmed = line.trim();
        if let Some(val) = trimmed.strip_prefix("enabled:") {
            let v = val.trim().to_ascii_lowercase();
            if v == "true" {
                return Some(true);
            }
            if v == "false" {
                return Some(false);
            }
        }
        if let Some(val) = trimmed.strip_prefix("state:") {
            let v = val.trim().to_ascii_uppercase();
            if v == "ON" || v == "TURNING_ON" {
                return Some(true);
            }
            if v == "OFF" || v == "TURNING_OFF" {
                return Some(false);
            }
        }
    }
    None
}

pub fn parse_hardware_toggles_output(
    settings_raw: &str,
    bt_dumpsys_raw: Option<&str>,
) -> HardwareTogglesState {
    let mut wifi_raw: Option<&str> = None;
    let mut bt_raw: Option<&str> = None;
    let mut zen_raw: Option<&str> = None;

    for line in settings_raw.lines() {
        let trimmed = line.trim();
        if let Some(v) = trimmed.strip_prefix("WIFI=") {
            wifi_raw = Some(v.trim());
        } else if let Some(v) = trimmed.strip_prefix("BT=") {
            bt_raw = Some(v.trim());
        } else if let Some(v) = trimmed.strip_prefix("ZEN=") {
            zen_raw = Some(v.trim());
        }
    }

    // Fallback to positional lines if unprefixed output is passed
    if wifi_raw.is_none() && bt_raw.is_none() && zen_raw.is_none() {
        let lines: Vec<&str> = settings_raw.lines().map(|l| l.trim()).collect();
        wifi_raw = lines.first().copied();
        bt_raw = lines.get(1).copied();
        zen_raw = lines.get(2).copied();
    }

    let bt_from_dumpsys = bt_dumpsys_raw.and_then(parse_bluetooth_manager_enabled);
    let bt_from_settings = matches!(bt_raw.unwrap_or("0"), "1" | "2");

    HardwareTogglesState {
        wifi_enabled: matches!(wifi_raw.unwrap_or("0"), "1" | "2"),
        bluetooth_enabled: bt_from_dumpsys.unwrap_or(bt_from_settings),
        dnd_enabled: matches!(zen_raw.unwrap_or("0"), "1" | "2" | "3"),
    }
}

pub async fn fetch_hardware_toggles_state(
    custom_adb: Option<&str>,
    raw_serial: &str,
) -> Result<HardwareTogglesState, AdbServiceError> {
    let serial = validate_serial(raw_serial)?;
    let (binary_path, _) = resolve_adb_binary(custom_adb)?;

    let settings_args = [
        "-s",
        serial.as_str(),
        "shell",
        "echo WIFI=$(settings get global wifi_on); echo BT=$(settings get global bluetooth_on); echo ZEN=$(settings get global zen_mode)",
    ];
    let settings_out =
        run_adb_command(&binary_path, &settings_args, MEDIA_QUERY_TIMEOUT_MS).await?;

    let bt_args = [
        "-s",
        serial.as_str(),
        "shell",
        "dumpsys",
        "bluetooth_manager",
    ];
    let bt_out = run_adb_command(&binary_path, &bt_args, MEDIA_QUERY_TIMEOUT_MS)
        .await
        .ok()
        .map(|o| o.stdout);

    Ok(parse_hardware_toggles_output(
        &settings_out.stdout,
        bt_out.as_deref(),
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_active_spotify_session_and_hardware_toggles() {
        let sample = r#"
    package=com.spotify.music
      ownerPid=1234
      active=true
      state=PlaybackState {state=3, position=138000, buffered position=0}
      metadata: size=4, description=Intro (Infected World), Sickick, Trap Symphony
"#;
        let snap = parse_dumpsys_media_session(sample);
        assert!(snap.has_active_session);
        assert_eq!(snap.app_label, "Spotify");
        assert_eq!(snap.title, "Intro (Infected World)");
        assert_eq!(snap.artist, "Sickick");
        assert_eq!(snap.playback_state, "playing");

        let toggles = parse_hardware_toggles_output(
            "WIFI=1\nBT=0\nZEN=1\n",
            Some("Bluetooth Status\n  enabled: true\n  state: ON\n"),
        );
        assert!(toggles.wifi_enabled);
        assert!(toggles.bluetooth_enabled);
        assert!(toggles.dnd_enabled);
    }
}
