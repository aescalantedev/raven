use crate::activity::logger::ActivityLogger;
use crate::process::external_runner::{AdbServiceError, resolve_adb_binary, run_adb_command};
use crate::services::adb_service::AdbService;
use crate::terminal::validator::{
    TerminalParsedCommand, validate_and_parse_command, validate_unrestricted_command,
};
use serde::{Deserialize, Serialize};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

const TERMINAL_TIMEOUT_MS: u64 = 15_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalExecutionResult {
    pub command: String,
    pub sanitized_args: Vec<String>,
    pub stdout: String,
    pub stderr: String,
    pub exit_code: Option<i32>,
    pub duration_ms: u64,
    pub timestamp: String,
    pub device_serial: String,
    pub is_error: bool,
    pub warning: Option<String>,
}

pub struct TerminalService;

impl TerminalService {
    /// Executes a diagnostic or unrestricted ADB command on the target device or host.
    pub async fn execute(
        custom_adb_path: Option<&str>,
        raw_serial: &str,
        raw_command: &str,
        unrestricted: bool,
    ) -> Result<TerminalExecutionResult, AdbServiceError> {
        let start_instant = Instant::now();
        let parsed = if unrestricted {
            validate_unrestricted_command(raw_command)?
        } else {
            validate_and_parse_command(raw_command)?
        };

        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let timestamp = format_timestamp(now_ms);

        match parsed {
            TerminalParsedCommand::Help => {
                let help_text = "\
Raven - Comandos de diagnóstico autorizados:
===================================================
  devices [-l]                  Lista dispositivos detectados por ADB
  getprop [clave]               Consulta propiedades del sistema Android
  wm size                       Consulta resolución física y actual
  wm density                    Consulta densidad física de pantalla (DPI)
  dumpsys battery               Información y telemetría de batería
  dumpsys display               Parámetros del subsistema gráfico
  dumpsys meminfo [paquete]     Desglose de memoria RAM (global o por app)
  df [-h | -k] [/data]          Espacio en disco y particiones
  pm list packages [-3|-s|-d]   Lista de paquetes (usuario, sistema o deshabilitados)
  cat /proc/meminfo             Métricas directas de memoria del kernel
  cat /proc/uptime              Tiempo transcurrido desde el encendido
  cat /proc/loadavg             Promedios de carga de la CPU
  cat /proc/cpuinfo             Detalles de núcleos y arquitectura
  ip addr                       Configuración de interfaces de red y direcciones IP
  logcat -d [-t número]         Volcado reciente de registros de diagnóstico (máx. 500)
  clear                         Limpia el visor de la terminal
  help                          Muestra esta guía de comandos autorizados

Nota: Los comandos que modifican el estado (reinicios, ajustes) se ejecutan
desde la sección 'Herramientas' con confirmación explícita.
";
                Ok(TerminalExecutionResult {
                    command: raw_command.trim().to_string(),
                    sanitized_args: vec!["help".to_string()],
                    stdout: help_text.to_string(),
                    stderr: String::new(),
                    exit_code: Some(0),
                    duration_ms: start_instant.elapsed().as_millis() as u64,
                    timestamp,
                    device_serial: raw_serial.to_string(),
                    is_error: false,
                    warning: None,
                })
            }

            TerminalParsedCommand::Clear => Ok(TerminalExecutionResult {
                command: raw_command.trim().to_string(),
                sanitized_args: vec!["clear".to_string()],
                stdout: String::new(),
                stderr: String::new(),
                exit_code: Some(0),
                duration_ms: 0,
                timestamp,
                device_serial: raw_serial.to_string(),
                is_error: false,
                warning: None,
            }),

            TerminalParsedCommand::AdbDirect(args) => {
                let (adb_binary, _) = resolve_adb_binary(custom_adb_path)?;
                let ref_args: Vec<&str> = args.iter().map(|s| s.as_str()).collect();

                let out = run_adb_command(&adb_binary, &ref_args, TERMINAL_TIMEOUT_MS).await?;
                let duration_ms = start_instant.elapsed().as_millis() as u64;
                let is_error = out.exit_code != Some(0);

                ActivityLogger::log_with_metrics(
                    "terminal",
                    format!("ADB: {}", args.join(" ")),
                    format!("Salida: {} bytes", out.stdout.len()),
                    Some(raw_serial.to_string()),
                    if is_error { "error" } else { "success" },
                    out.exit_code,
                    Some(duration_ms),
                );

                Ok(TerminalExecutionResult {
                    command: raw_command.trim().to_string(),
                    sanitized_args: args,
                    stdout: out.stdout,
                    stderr: out.stderr,
                    exit_code: out.exit_code,
                    duration_ms,
                    timestamp,
                    device_serial: raw_serial.to_string(),
                    is_error,
                    warning: None,
                })
            }

            TerminalParsedCommand::AdbShell(args) => {
                let (adb_binary, serial) =
                    AdbService::ensure_device_ready(custom_adb_path, raw_serial).await?;

                let mut cmd_args: Vec<&str> = vec!["-s", serial.as_str(), "shell"];
                for arg in &args {
                    cmd_args.push(arg.as_str());
                }

                let out = run_adb_command(&adb_binary, &cmd_args, TERMINAL_TIMEOUT_MS).await?;
                let duration_ms = start_instant.elapsed().as_millis() as u64;
                let is_error = out.exit_code != Some(0);

                ActivityLogger::log_with_metrics(
                    "terminal",
                    format!("Shell: {}", args.join(" ")),
                    format!("Salida: {} bytes", out.stdout.len()),
                    Some(serial.clone()),
                    if is_error { "error" } else { "success" },
                    out.exit_code,
                    Some(duration_ms),
                );

                Ok(TerminalExecutionResult {
                    command: raw_command.trim().to_string(),
                    sanitized_args: args,
                    stdout: out.stdout,
                    stderr: out.stderr,
                    exit_code: out.exit_code,
                    duration_ms,
                    timestamp,
                    device_serial: serial,
                    is_error,
                    warning: None,
                })
            }
        }
    }
}

fn format_timestamp(epoch_ms: u64) -> String {
    let secs = epoch_ms / 1000;
    let rem_secs = secs % 86400;
    let hours = rem_secs / 3600;
    let minutes = (rem_secs % 3600) / 60;
    let seconds = rem_secs % 60;
    format!("{:02}:{:02}:{:02}", hours, minutes, seconds)
}
