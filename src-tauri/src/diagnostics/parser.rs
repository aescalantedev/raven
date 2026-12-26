use crate::diagnostics::models::{
    BatteryDiagnostics, DisplayDiagnostics, MemoryDiagnostics, StorageDiagnostics,
};

/// Parses raw `dumpsys battery` output into structured battery metrics.
pub fn parse_battery_dumpsys(raw: &str) -> Option<BatteryDiagnostics> {
    if raw.trim().is_empty() {
        return None;
    }

    let mut level: Option<u8> = None;
    let mut scale: u8 = 100;
    let mut status_code: u8 = 1; // 1 = Unknown, 2 = Charging, 3 = Discharging, 4 = Not charging, 5 = Full
    let mut health_code: u8 = 1;
    let mut present = true;
    let mut temp_raw: Option<f32> = None;
    let mut voltage: Option<u32> = None;
    let mut technology = "Li-ion".to_string();
    let mut ac_powered = false;
    let mut usb_powered = false;
    let mut wireless_powered = false;

    for line in raw.lines() {
        let trimmed = line.trim();
        if let Some((k, v)) = trimmed.split_once(':') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim();

            match key.as_str() {
                "level" => level = val.parse().ok(),
                "scale" => {
                    if let Ok(s) = val.parse::<u8>() {
                        if s > 0 {
                            scale = s;
                        }
                    }
                }
                "status" => status_code = val.parse().unwrap_or(1),
                "health" => health_code = val.parse().unwrap_or(1),
                "present" => present = val.eq_ignore_ascii_case("true"),
                "temperature" => {
                    if let Ok(t) = val.parse::<f32>() {
                        temp_raw = Some(t / 10.0);
                    }
                }
                "voltage" => voltage = val.parse().ok(),
                "technology" => {
                    if !val.is_empty() {
                        technology = val.to_string();
                    }
                }
                "ac powered" => ac_powered = val.eq_ignore_ascii_case("true"),
                "usb powered" => usb_powered = val.eq_ignore_ascii_case("true"),
                "wireless powered" => wireless_powered = val.eq_ignore_ascii_case("true"),
                _ => {}
            }
        }
    }

    let lvl = level?;
    let normalized_level = if scale > 0 {
        ((lvl as f32 / scale as f32) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u8
    } else {
        lvl
    };

    let is_charging = ac_powered || usb_powered || wireless_powered || status_code == 2;
    let status_str = match status_code {
        2 => "Cargando",
        3 => "En descarga",
        4 => "Sin carga",
        5 => "Completa",
        _ => {
            if is_charging {
                "Cargando"
            } else {
                "En uso"
            }
        }
    };

    let health_str = match health_code {
        2 => "Buena",
        3 => "Sobrecalentamiento",
        4 => "Agotada",
        5 => "Sobretensión",
        6 => "Fallo no especificado",
        7 => "Temperatura fría",
        _ => "Normal",
    };

    let power_source = if ac_powered {
        "Cargador AC"
    } else if usb_powered {
        "USB"
    } else if wireless_powered {
        "Inalámbrica"
    } else {
        "Batería"
    };

    Some(BatteryDiagnostics {
        level: normalized_level,
        scale,
        status: status_str.to_string(),
        is_charging,
        health: health_str.to_string(),
        present,
        temperature_celsius: temp_raw,
        voltage_mv: voltage,
        technology,
        power_source: power_source.to_string(),
    })
}

/// Parses `/proc/meminfo` output into memory metrics.
pub fn parse_meminfo(raw: &str) -> Option<MemoryDiagnostics> {
    if raw.trim().is_empty() {
        return None;
    }

    let mut mem_total: Option<u64> = None;
    let mut mem_free: Option<u64> = None;
    let mut mem_available: Option<u64> = None;
    let mut swap_total: u64 = 0;
    let mut swap_free: u64 = 0;

    for line in raw.lines() {
        let trimmed = line.trim();
        if let Some((k, rest)) = trimmed.split_once(':') {
            let key = k.trim();
            let num = rest
                .split_whitespace()
                .next()
                .and_then(|s| s.parse::<u64>().ok());

            match key {
                "MemTotal" => mem_total = num,
                "MemFree" => mem_free = num,
                "MemAvailable" => mem_available = num,
                "SwapTotal" => swap_total = num.unwrap_or(0),
                "SwapFree" => swap_free = num.unwrap_or(0),
                _ => {}
            }
        }
    }

    let total = mem_total?;
    let available = mem_available.or(mem_free)?;
    let free = mem_free.unwrap_or(0);
    let used = total.saturating_sub(available);
    let pct = if total > 0 {
        ((used as f64 / total as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u8
    } else {
        0
    };

    Some(MemoryDiagnostics {
        ram_total_kb: total,
        ram_free_kb: free,
        ram_available_kb: available,
        ram_used_kb: used,
        ram_percent_used: pct,
        swap_total_kb: swap_total,
        swap_free_kb: swap_free,
    })
}

/// Parses `df -k /data` into storage partition metrics.
pub fn parse_df_storage(raw: &str) -> Option<StorageDiagnostics> {
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with("Filesystem") {
            continue;
        }

        let parts: Vec<&str> = trimmed.split_whitespace().collect();
        // Format: Filesystem 1K-blocks Used Available Use% Mounted_on
        if parts.len() >= 5 {
            let blocks_1k = parts[1].parse::<u64>().ok()?;
            let used_1k = parts[2].parse::<u64>().ok()?;
            let avail_1k = parts[3].parse::<u64>().ok()?;

            let total_bytes = blocks_1k.saturating_mul(1024);
            let used_bytes = used_1k.saturating_mul(1024);
            let avail_bytes = avail_1k.saturating_mul(1024);

            let pct = if total_bytes > 0 {
                ((used_bytes as f64 / total_bytes as f64) * 100.0)
                    .round()
                    .clamp(0.0, 100.0) as u8
            } else {
                0
            };

            return Some(StorageDiagnostics {
                data_total_bytes: total_bytes,
                data_used_bytes: used_bytes,
                data_available_bytes: avail_bytes,
                data_percent_used: pct,
            });
        }
    }
    None
}

/// Parses `wm size` and `wm density` combined output.
pub fn parse_wm_display(size_output: &str, density_output: &str) -> Option<DisplayDiagnostics> {
    let mut physical_width = 0;
    let mut physical_height = 0;
    let mut physical_density = 0;
    let mut override_density = None;

    for line in size_output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Physical size:") {
            if let Some((w, h)) = rest.trim().split_once('x') {
                physical_width = w.trim().parse().unwrap_or(0);
                physical_height = h.trim().parse().unwrap_or(0);
            }
        }
    }

    for line in density_output.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Physical density:") {
            physical_density = rest.trim().parse().unwrap_or(0);
        } else if let Some(rest) = trimmed.strip_prefix("Override density:") {
            override_density = rest.trim().parse().ok();
        }
    }

    if physical_width > 0 && physical_height > 0 {
        Some(DisplayDiagnostics {
            physical_width,
            physical_height,
            physical_density_dpi: physical_density,
            override_density_dpi: override_density,
        })
    } else {
        None
    }
}

/// Formats raw uptime seconds into a human-readable string (e.g. "15d 22h 30m").
pub fn format_uptime_seconds(total_secs: u64) -> String {
    let days = total_secs / 86400;
    let rem_secs = total_secs % 86400;
    let hours = rem_secs / 3600;
    let mins = (rem_secs % 3600) / 60;

    if days > 0 {
        format!("{days}d {hours}h {mins}m")
    } else if hours > 0 {
        format!("{hours}h {mins}m")
    } else {
        format!("{mins}m")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_dumpsys_battery_output() {
        let sample = "\
Current Battery Service state:
  AC powered: false
  USB powered: true
  Wireless powered: false
  level: 82
  scale: 100
  status: 2
  health: 2
  present: true
  temperature: 315
  voltage: 4120
  technology: Li-poly
";
        let batt = parse_battery_dumpsys(sample).expect("Should parse battery");
        assert_eq!(batt.level, 82);
        assert_eq!(batt.scale, 100);
        assert_eq!(batt.status, "Cargando");
        assert!(batt.is_charging);
        assert_eq!(batt.health, "Buena");
        assert_eq!(batt.temperature_celsius, Some(31.5));
        assert_eq!(batt.voltage_mv, Some(4120));
        assert_eq!(batt.technology, "Li-poly");
        assert_eq!(batt.power_source, "USB");
    }

    #[test]
    fn parses_proc_meminfo() {
        let sample = "\
MemTotal:       11639692 kB
MemFree:          203872 kB
MemAvailable:    4290608 kB
Buffers:            2156 kB
Cached:          4051472 kB
SwapTotal:      12582908 kB
SwapFree:        7987164 kB
";
        let mem = parse_meminfo(sample).expect("Should parse meminfo");
        assert_eq!(mem.ram_total_kb, 11639692);
        assert_eq!(mem.ram_available_kb, 4290608);
        assert_eq!(mem.swap_total_kb, 12582908);
        assert!(mem.ram_percent_used > 50 && mem.ram_percent_used < 70);
    }

    #[test]
    fn parses_df_data_storage() {
        let sample = "\
Filesystem       1K-blocks      Used Available Use% Mounted on
/dev/block/dm-67 502184928 113674572 387973488  23% /data/user/0
";
        let storage = parse_df_storage(sample).expect("Should parse storage");
        assert_eq!(storage.data_total_bytes, 502184928 * 1024);
        assert_eq!(storage.data_used_bytes, 113674572 * 1024);
        assert_eq!(storage.data_percent_used, 23);
    }

    #[test]
    fn parses_wm_size_and_density() {
        let size_sample = "Physical size: 1280x2772\n";
        let density_sample = "Physical density: 520\nOverride density: 399\n";
        let disp = parse_wm_display(size_sample, density_sample).expect("Should parse display");
        assert_eq!(disp.physical_width, 1280);
        assert_eq!(disp.physical_height, 2772);
        assert_eq!(disp.physical_density_dpi, 520);
        assert_eq!(disp.override_density_dpi, Some(399));
    }
}
