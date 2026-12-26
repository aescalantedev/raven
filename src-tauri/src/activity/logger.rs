use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

/// Structured log entry for operations conducted within Raven.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityLogEntry {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub detail: String,
    pub timestamp: String,
    pub timestamp_epoch_ms: u64,
    pub device_serial: Option<String>,
    pub status: String,
    pub exit_code: Option<i32>,
    pub duration_ms: Option<u64>,
}

static ACTIVITY_BUFFER: Mutex<Vec<ActivityLogEntry>> = Mutex::new(Vec::new());
static SEQ_COUNTER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(1000);
const MAX_LOG_ENTRIES: usize = 150;

pub struct ActivityLogger;

impl ActivityLogger {
    /// Appends a new activity entry to the thread-safe circular log.
    pub fn log(
        kind: impl Into<String>,
        title: impl Into<String>,
        detail: impl Into<String>,
        device_serial: Option<String>,
        status: impl Into<String>,
    ) -> ActivityLogEntry {
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let seq = SEQ_COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let id = format!("act_{}_{}", now_ms, seq);
        let timestamp = chrono_like_format(now_ms);

        let entry = ActivityLogEntry {
            id,
            kind: kind.into(),
            title: title.into(),
            detail: detail.into(),
            timestamp,
            timestamp_epoch_ms: now_ms,
            device_serial,
            status: status.into(),
            exit_code: None,
            duration_ms: None,
        };

        if let Ok(mut guard) = ACTIVITY_BUFFER.lock() {
            guard.insert(0, entry.clone());
            if guard.len() > MAX_LOG_ENTRIES {
                guard.truncate(MAX_LOG_ENTRIES);
            }
        }

        entry
    }

    /// Appends an activity entry with exit code and duration metrics.
    pub fn log_with_metrics(
        kind: impl Into<String>,
        title: impl Into<String>,
        detail: impl Into<String>,
        device_serial: Option<String>,
        status: impl Into<String>,
        exit_code: Option<i32>,
        duration_ms: Option<u64>,
    ) -> ActivityLogEntry {
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let seq = SEQ_COUNTER.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let id = format!("act_{}_{}", now_ms, seq);
        let timestamp = chrono_like_format(now_ms);

        let entry = ActivityLogEntry {
            id,
            kind: kind.into(),
            title: title.into(),
            detail: detail.into(),
            timestamp,
            timestamp_epoch_ms: now_ms,
            device_serial,
            status: status.into(),
            exit_code,
            duration_ms,
        };

        if let Ok(mut guard) = ACTIVITY_BUFFER.lock() {
            guard.insert(0, entry.clone());
            if guard.len() > MAX_LOG_ENTRIES {
                guard.truncate(MAX_LOG_ENTRIES);
            }
        }

        entry
    }

    /// Exports the current activity log as formatted JSON or text.
    pub fn export_logs(format_type: &str) -> String {
        let items = Self::list_recent(Some(MAX_LOG_ENTRIES));
        if format_type.eq_ignore_ascii_case("json") {
            serde_json::to_string_pretty(&items).unwrap_or_else(|_| "[]".to_string())
        } else {
            let mut out = String::new();
            out.push_str("=================================================================\n");
            out.push_str("                   RAVEN - REGISTRO DE ACTIVIDAD                 \n");
            out.push_str("=================================================================\n\n");
            for item in items {
                out.push_str(&format!(
                    "[{}] [{}] {}\nDetalle: {}\nDispositivo: {}\nResultado: {} | Código: {} | Duración: {} ms\n\n",
                    item.timestamp,
                    item.kind.to_uppercase(),
                    item.title,
                    item.detail,
                    item.device_serial.as_deref().unwrap_or("N/A"),
                    item.status.to_uppercase(),
                    item.exit_code.map(|c| c.to_string()).unwrap_or_else(|| "N/A".to_string()),
                    item.duration_ms.map(|d| d.to_string()).unwrap_or_else(|| "N/A".to_string())
                ));
            }
            out
        }
    }

    /// Retrieves the most recent activity entries, up to `limit`.
    pub fn list_recent(limit: Option<usize>) -> Vec<ActivityLogEntry> {
        let max = limit.unwrap_or(50).clamp(1, MAX_LOG_ENTRIES);
        if let Ok(guard) = ACTIVITY_BUFFER.lock() {
            guard.iter().take(max).cloned().collect()
        } else {
            Vec::new()
        }
    }

    /// Clears the activity log.
    pub fn clear() {
        if let Ok(mut guard) = ACTIVITY_BUFFER.lock() {
            guard.clear();
        }
    }
}

fn chrono_like_format(epoch_ms: u64) -> String {
    let secs = epoch_ms / 1000;
    let days = secs / 86400;
    let rem_secs = secs % 86400;
    let hours = rem_secs / 3600;
    let minutes = (rem_secs % 3600) / 60;
    let seconds = rem_secs % 60;

    let (year, month, day) = days_to_ymd(days);
    format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
        year, month, day, hours, minutes, seconds
    )
}

fn days_to_ymd(days: u64) -> (u64, u64, u64) {
    let mut d = days;
    let mut y = 1970;
    loop {
        let leap = is_leap_year(y);
        let days_in_year = if leap { 366 } else { 365 };
        if d >= days_in_year {
            d -= days_in_year;
            y += 1;
        } else {
            break;
        }
    }
    let leap = is_leap_year(y);
    let mut m = 1;
    let days_in_months = [
        31,
        if leap { 29 } else { 28 },
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];
    for &dim in &days_in_months {
        if d >= dim {
            d -= dim;
            m += 1;
        } else {
            break;
        }
    }
    (y, m, d + 1)
}

fn is_leap_year(y: u64) -> bool {
    (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0)
}
