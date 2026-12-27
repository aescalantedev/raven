use crate::process::external_runner::{AdbServiceError, resolve_adb_binary, run_adb_command};
use crate::services::adb_parser::validate_serial;
use crate::services::adb_service::current_epoch_ms;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

const NOTIFICATION_QUERY_TIMEOUT_MS: u64 = 5_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceNotificationItem {
    pub id: String,
    pub package_name: String,
    pub app_label: String,
    pub title: String,
    pub text: String,
    pub post_time_epoch_ms: Option<u64>,
    pub is_ongoing: bool,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceNotificationsSnapshot {
    pub source: String,
    pub can_reply: bool,
    pub items: Vec<DeviceNotificationItem>,
    pub fetched_at_epoch_ms: u64,
}

fn friendly_app_label(pkg: &str) -> String {
    match pkg {
        "com.whatsapp" => "WhatsApp".to_string(),
        "com.whatsapp.w4b" => "WhatsApp Business".to_string(),
        "org.telegram.messenger" => "Telegram".to_string(),
        "com.google.android.gm" => "Gmail".to_string(),
        "com.google.android.apps.messaging" => "Mensajes".to_string(),
        "com.instagram.android" => "Instagram".to_string(),
        "com.discord" => "Discord".to_string(),
        "com.spotify.music" => "Spotify".to_string(),
        "com.google.android.youtube" => "YouTube".to_string(),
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

fn extract_extra_value(line: &str, key: &str) -> Option<String> {
    let idx = line.find(key)?;
    let rest = line[idx + key.len()..].trim();
    // Android dumpsys format: `android.title=String (Hello World)` or `android.title=Hello`
    if let Some(after_type) = rest.strip_prefix("String (") {
        if let Some(end_paren) = after_type.rfind(')') {
            return Some(after_type[..end_paren].trim().to_string());
        }
    }
    if let Some(after_type) = rest.strip_prefix("SpannableString (") {
        if let Some(end_paren) = after_type.rfind(')') {
            return Some(after_type[..end_paren].trim().to_string());
        }
    }
    if let Some(after_type) = rest.strip_prefix("CharSequence (") {
        if let Some(end_paren) = after_type.rfind(')') {
            return Some(after_type[..end_paren].trim().to_string());
        }
    }
    let clean = rest.trim_end_matches(',').trim();
    if clean.is_empty() || clean == "null" {
        None
    } else {
        Some(clean.to_string())
    }
}

fn is_system_noise_notification(pkg: &str, is_ongoing: bool) -> bool {
    let lower = pkg.to_ascii_lowercase();
    if lower == "android"
        || lower.starts_with("com.android.systemui")
        || lower == "com.xiaomi.mi_connect_service"
        || lower == "com.xiaomi.mirror"
        || lower.contains("mi_connect_service")
        || lower.ends_with(".mirror")
        || lower.ends_with(".mirro")
    {
        return true;
    }

    if is_ongoing
        && (lower.starts_with("com.android.")
            || lower.starts_with("com.xiaomi.")
            || lower.starts_with("com.miui.")
            || lower.starts_with("com.samsung.android.")
            || lower.starts_with("com.sec.android.")
            || lower.starts_with("com.oplus.")
            || lower.starts_with("com.coloros."))
    {
        return true;
    }

    false
}

/// Parses `adb shell dumpsys notification --noredact` output into structured read-only notifications.
pub fn parse_dumpsys_notifications(raw: &str) -> Vec<DeviceNotificationItem> {
    let mut results = Vec::new();
    let mut seen_keys: HashSet<String> = HashSet::new();

    let mut current_pkg: Option<String> = None;
    let mut current_key: Option<String> = None;
    let mut current_title: Option<String> = None;
    let mut current_text: Option<String> = None;
    let mut current_post_time: Option<u64> = None;
    let mut current_ongoing = false;

    let flush_current = |pkg_opt: &mut Option<String>,
                         key_opt: &mut Option<String>,
                         title_opt: &mut Option<String>,
                         text_opt: &mut Option<String>,
                         post_time_opt: &mut Option<u64>,
                         ongoing: &mut bool,
                         out: &mut Vec<DeviceNotificationItem>,
                         seen: &mut HashSet<String>| {
        if let Some(pkg) = pkg_opt.take() {
            let title = title_opt.take().unwrap_or_default();
            let text = text_opt.take().unwrap_or_default();
            let key = key_opt
                .take()
                .unwrap_or_else(|| format!("{pkg}:{title}:{text}"));
            let post_time = post_time_opt.take();
            let is_ongoing = *ongoing;
            *ongoing = false;

            // Skip empty system/OEM noise or duplicate keys
            if (!title.is_empty() || !text.is_empty())
                && !is_system_noise_notification(&pkg, is_ongoing)
                && seen.insert(key.clone())
            {
                out.push(DeviceNotificationItem {
                    id: key,
                    app_label: friendly_app_label(&pkg),
                    package_name: pkg,
                    title: if title.is_empty() {
                        "Notificación".to_string()
                    } else {
                        title
                    },
                    text,
                    post_time_epoch_ms: post_time,
                    is_ongoing,
                    source: "adb_readonly".to_string(),
                });
            }
        } else {
            *key_opt = None;
            *title_opt = None;
            *text_opt = None;
            *post_time_opt = None;
            *ongoing = false;
        }
    };

    for line in raw.lines() {
        let trimmed = line.trim();

        if trimmed.starts_with("NotificationRecord(") {
            flush_current(
                &mut current_pkg,
                &mut current_key,
                &mut current_title,
                &mut current_text,
                &mut current_post_time,
                &mut current_ongoing,
                &mut results,
                &mut seen_keys,
            );

            if let Some(pkg_start) = trimmed.find("pkg=") {
                let rest = &trimmed[pkg_start + 4..];
                let pkg = rest.split_whitespace().next().unwrap_or("").to_string();
                if !pkg.is_empty() {
                    current_pkg = Some(pkg);
                }
            }
            if let Some(key_start) = trimmed.find("key=") {
                let rest = &trimmed[key_start + 4..];
                let key = rest
                    .split(|c: char| c.is_whitespace() || c == ':')
                    .next()
                    .unwrap_or("")
                    .to_string();
                if !key.is_empty() {
                    current_key = Some(key);
                }
            }
            if trimmed.contains("FLAG_ONGOING_EVENT") || trimmed.contains("ongoing=true") {
                current_ongoing = true;
            }
            continue;
        }

        if current_pkg.is_none() {
            continue;
        }

        if trimmed.contains("android.title=") {
            if let Some(val) = extract_extra_value(trimmed, "android.title=") {
                current_title = Some(val);
            }
        } else if trimmed.contains("android.text=") {
            if let Some(val) = extract_extra_value(trimmed, "android.text=") {
                current_text = Some(val);
            }
        } else if trimmed.contains("android.bigText=") && current_text.is_none() {
            if let Some(val) = extract_extra_value(trimmed, "android.bigText=") {
                current_text = Some(val);
            }
        } else if trimmed.starts_with("mUpdateTimeMs=") || trimmed.starts_with("postTime=") {
            if let Some(eq_idx) = trimmed.find('=') {
                let num_str = trimmed[eq_idx + 1..]
                    .split_whitespace()
                    .next()
                    .unwrap_or("");
                if let Ok(ts) = num_str.parse::<u64>() {
                    if ts > 1_000_000_000_000 {
                        current_post_time = Some(ts);
                    }
                }
            }
        } else if trimmed.contains("FLAG_ONGOING_EVENT") {
            current_ongoing = true;
        }
    }

    flush_current(
        &mut current_pkg,
        &mut current_key,
        &mut current_title,
        &mut current_text,
        &mut current_post_time,
        &mut current_ongoing,
        &mut results,
        &mut seen_keys,
    );

    // Sort newest first when timestamps are present, and cap to 15 items
    results.sort_by(|a, b| {
        b.post_time_epoch_ms
            .unwrap_or(0)
            .cmp(&a.post_time_epoch_ms.unwrap_or(0))
    });
    results.truncate(15);
    results
}

pub async fn fetch_device_notifications(
    custom_adb: Option<&str>,
    raw_serial: &str,
) -> Result<DeviceNotificationsSnapshot, AdbServiceError> {
    let serial = validate_serial(raw_serial)?;
    let (binary_path, _) = resolve_adb_binary(custom_adb)?;

    let args_noredact = [
        "-s",
        serial.as_str(),
        "shell",
        "dumpsys",
        "notification",
        "--noredact",
    ];
    let out = run_adb_command(&binary_path, &args_noredact, NOTIFICATION_QUERY_TIMEOUT_MS).await?;

    let raw_text = if out.exit_code == Some(0) && !out.stdout.trim().is_empty() {
        out.stdout
    } else {
        let args_plain = ["-s", serial.as_str(), "shell", "dumpsys", "notification"];
        let fallback =
            run_adb_command(&binary_path, &args_plain, NOTIFICATION_QUERY_TIMEOUT_MS).await?;
        fallback.stdout
    };

    let items = parse_dumpsys_notifications(&raw_text);

    Ok(DeviceNotificationsSnapshot {
        source: "adb_readonly".to_string(),
        can_reply: false,
        items,
        fetched_at_epoch_ms: current_epoch_ms(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_whatsapp_and_gmail_notifications_and_skips_systemui() {
        let sample = r#"
  NotificationRecord(0x1234 pkg=com.android.systemui user=UserHandle{0} id=1 key=0|com.android.systemui|1|null|1000: Notification(channel=sys))
    extras={
      android.title=String (Sistema)
      android.text=String (Depuración USB conectada)
    }
  NotificationRecord(0x2222 pkg=com.xiaomi.mi_connect_service user=UserHandle{0} id=2 key=0|com.xiaomi.mi_connect_service|2|null|1000: Notification(channel=bg))
    extras={
      android.title=String (Mi_connect_service)
      android.text=String (Running)
    }
  NotificationRecord(0x3333 pkg=com.xiaomi.mirror user=UserHandle{0} id=3 key=0|com.xiaomi.mirror|3|null|1000: Notification(channel=bg))
    extras={
      android.title=String (Mirro)
      android.text=String (Activo)
    }
  NotificationRecord(0x5678 pkg=com.whatsapp user=UserHandle{0} id=10 key=0|com.whatsapp|10|null|10234: Notification(channel=chats))
    mUpdateTimeMs=1735140000000
    extras={
      android.title=String (Instinct)
      android.text=String (¿Probaste la latencia por USB?)
    }
  NotificationRecord(0x9abc pkg=com.google.android.gm user=UserHandle{0} id=20 key=0|com.google.android.gm|20|null|10235: Notification(channel=mail))
    mUpdateTimeMs=1735140500000
    extras={
      android.title=String (GitHub)
      android.text=String (New release published)
    }
"#;
        let parsed = parse_dumpsys_notifications(sample);
        assert_eq!(parsed.len(), 2);
        assert_eq!(parsed[0].app_label, "Gmail");
        assert_eq!(parsed[0].title, "GitHub");
        assert_eq!(parsed[1].app_label, "WhatsApp");
        assert_eq!(parsed[1].text, "¿Probaste la latencia por USB?");
        assert_eq!(parsed[1].source, "adb_readonly");
    }
}
