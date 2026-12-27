use crate::process::external_runner::{AdbErrorCode, AdbServiceError};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TerminalParsedCommand {
    Help,
    Clear,
    AdbDirect(Vec<String>),
    AdbShell(Vec<String>),
}

/// Parses and validates user input for the controlled ADB terminal.
/// Strictly blocks shell operators, pipelines, and unapproved commands.
pub fn validate_and_parse_command(input: &str) -> Result<TerminalParsedCommand, AdbServiceError> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "Introduce un comando para ejecutar.",
            None,
        ));
    }

    // 1. Strict rejection of shell metacharacters and piping
    let forbidden_chars = [';', '&', '|', '`', '$', '<', '>', '\n', '\r', '\0'];
    for c in forbidden_chars {
        if trimmed.contains(c) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Se rechazó la ejecución: no se permiten operadores de encadenamiento, pipes o redirecciones.",
                Some(format!("Carácter denegado: '{c}'")),
            ));
        }
    }

    // 2. Tokenize command arguments
    let mut tokens: Vec<String> = trimmed.split_whitespace().map(|s| s.to_string()).collect();

    if tokens.is_empty() {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "Comando vacío.",
            None,
        ));
    }

    // Strip leading "adb" if present (e.g. `adb devices` or `devices`)
    if tokens[0].eq_ignore_ascii_case("adb") {
        tokens.remove(0);
        if tokens.is_empty() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Especifica una instrucción de ADB (ej. 'devices', 'getprop').",
                None,
            ));
        }
    }

    // Strip leading "shell" if user typed `adb shell ...` or `shell ...`
    if tokens[0].eq_ignore_ascii_case("shell") {
        tokens.remove(0);
        if tokens.is_empty() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Especifica la instrucción para el shell de Android.",
                None,
            ));
        }
    }

    let verb = tokens[0].to_ascii_lowercase();

    // Internal terminal commands
    if verb == "help" {
        return Ok(TerminalParsedCommand::Help);
    }
    if verb == "clear" || verb == "cls" {
        return Ok(TerminalParsedCommand::Clear);
    }

    // ADB direct host commands
    if verb == "devices" {
        let mut args = vec!["devices".to_string()];
        if tokens.len() > 1 && tokens[1] == "-l" {
            args.push("-l".to_string());
        }
        return Ok(TerminalParsedCommand::AdbDirect(args));
    }

    // Whitelisted Android shell commands
    match verb.as_str() {
        "getprop" => {
            // Allowed: `getprop` or `getprop <prop.key>`
            if tokens.len() > 2 {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Uso permitido: 'getprop' o 'getprop [clave_de_propiedad]'.",
                    None,
                ));
            }
            if tokens.len() == 2 && !is_safe_identifier(&tokens[1]) {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "La clave de propiedad indicada contiene caracteres no permitidos.",
                    Some(tokens[1].clone()),
                ));
            }
            Ok(TerminalParsedCommand::AdbShell(tokens))
        }

        "wm" => {
            // Allowed: `wm size`, `wm density`
            if tokens.len() < 2 {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Uso permitido: 'wm size' o 'wm density'.",
                    None,
                ));
            }
            let sub = tokens[1].to_ascii_lowercase();
            if sub == "size" || sub == "density" {
                Ok(TerminalParsedCommand::AdbShell(vec!["wm".to_string(), sub]))
            } else {
                Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Solo se admiten las operaciones de consulta 'wm size' y 'wm density'.",
                    None,
                ))
            }
        }

        "dumpsys" => {
            // Allowed: `dumpsys battery`, `dumpsys display`, `dumpsys meminfo [pkg]`
            if tokens.len() < 2 {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Uso permitido: 'dumpsys battery', 'dumpsys display' o 'dumpsys meminfo [paquete]'.",
                    None,
                ));
            }
            let service = tokens[1].to_ascii_lowercase();
            match service.as_str() {
                "battery" | "display" => Ok(TerminalParsedCommand::AdbShell(vec![
                    "dumpsys".to_string(),
                    service,
                ])),
                "meminfo" => {
                    let mut args = vec!["dumpsys".to_string(), "meminfo".to_string()];
                    if tokens.len() >= 3 {
                        if !is_safe_identifier(&tokens[2]) {
                            return Err(AdbServiceError::new(
                                AdbErrorCode::ExecutionFailed,
                                "El identificador de paquete especificado no es válido.",
                                None,
                            ));
                        }
                        args.push(tokens[2].clone());
                    }
                    Ok(TerminalParsedCommand::AdbShell(args))
                }
                _ => Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Servicio dumpsys restringido. Solo se admiten: battery, display, meminfo.",
                    None,
                )),
            }
        }

        "df" => {
            // Allowed: `df`, `df -h`, `df -k`, `df /data`, `df -h /data`
            let mut args = vec!["df".to_string()];
            for token in tokens.iter().skip(1) {
                let lower = token.to_ascii_lowercase();
                if lower == "-h"
                    || lower == "-k"
                    || lower == "/data"
                    || lower == "/sdcard"
                    || lower == "/system"
                {
                    args.push(lower);
                } else {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::ExecutionFailed,
                        "Argumento no permitido para df. Argumentos válidos: -h, -k, /data, /sdcard, /system.",
                        Some(token.clone()),
                    ));
                }
            }
            Ok(TerminalParsedCommand::AdbShell(args))
        }

        "pm" => {
            // Allowed: `pm list packages [-3 | -s | -d | -e]`
            if tokens.len() >= 3
                && tokens[1].eq_ignore_ascii_case("list")
                && tokens[2].eq_ignore_ascii_case("packages")
            {
                let mut args = vec!["pm".to_string(), "list".to_string(), "packages".to_string()];
                for opt in tokens.iter().skip(3) {
                    let l = opt.to_ascii_lowercase();
                    if l == "-3" || l == "-s" || l == "-d" || l == "-e" || l == "-u" {
                        args.push(l);
                    } else {
                        return Err(AdbServiceError::new(
                            AdbErrorCode::ExecutionFailed,
                            "Filtro no permitido para 'pm list packages'. Opciones válidas: -3, -s, -d, -e, -u.",
                            Some(opt.clone()),
                        ));
                    }
                }
                Ok(TerminalParsedCommand::AdbShell(args))
            } else {
                Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Comando pm restringido. Uso admitido: 'pm list packages [-3|-s|-d|-e]'.",
                    None,
                ))
            }
        }

        "cat" => {
            // Allowed: `cat /proc/meminfo`, `cat /proc/uptime`, `cat /proc/loadavg`, `cat /proc/cpuinfo`
            if tokens.len() != 2 {
                return Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Uso permitido: 'cat /proc/meminfo', 'cat /proc/uptime', 'cat /proc/loadavg', 'cat /proc/cpuinfo'.",
                    None,
                ));
            }
            let target = tokens[1].to_ascii_lowercase();
            if target == "/proc/meminfo"
                || target == "/proc/uptime"
                || target == "/proc/loadavg"
                || target == "/proc/cpuinfo"
            {
                Ok(TerminalParsedCommand::AdbShell(vec![
                    "cat".to_string(),
                    target,
                ]))
            } else {
                Err(AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "Acceso restringido a archivos procfs. Rutas permitidas: /proc/meminfo, /proc/uptime, /proc/loadavg, /proc/cpuinfo.",
                    Some(tokens[1].clone()),
                ))
            }
        }

        "ip" => {
            // Allowed: `ip addr`, `ip route`
            if tokens.len() >= 2 {
                let sub = tokens[1].to_ascii_lowercase();
                if sub == "addr" || sub == "address" || sub == "route" {
                    return Ok(TerminalParsedCommand::AdbShell(vec!["ip".to_string(), sub]));
                }
            }
            Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Uso permitido de ip: 'ip addr' o 'ip route'.",
                None,
            ))
        }

        "logcat" => {
            // Allowed: `logcat -d`, `logcat -d -t 100`, etc.
            let mut args = vec!["logcat".to_string(), "-d".to_string()];
            let mut i = 1;
            while i < tokens.len() {
                let tok = tokens[i].to_ascii_lowercase();
                if tok == "-d" {
                    // already included
                } else if tok == "-t" && i + 1 < tokens.len() {
                    i += 1;
                    let count: u32 = tokens[i].parse().map_err(|_| {
                        AdbServiceError::new(
                            AdbErrorCode::ExecutionFailed,
                            "El límite de líneas -t debe ser un número entero positivo.",
                            None,
                        )
                    })?;
                    let clamped = count.clamp(1, 500); // Protect UI from memory flooding
                    args.push("-t".to_string());
                    args.push(clamped.to_string());
                } else {
                    return Err(AdbServiceError::new(
                        AdbErrorCode::ExecutionFailed,
                        "Argumento no admitido para logcat en modo terminal de diagnóstico. Uso: 'logcat -d [-t número]'.",
                        Some(tokens[i].clone()),
                    ));
                }
                i += 1;
            }
            Ok(TerminalParsedCommand::AdbShell(args))
        }

        "uptime" => Ok(TerminalParsedCommand::AdbShell(vec!["uptime".to_string()])),
        "whoami" => Ok(TerminalParsedCommand::AdbShell(vec!["whoami".to_string()])),

        _ => Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            format!(
                "Comando '{verb}' no admitido por la política de seguridad controlada de Raven. Escribe 'help' para ver los comandos de diagnóstico autorizados."
            ),
            None,
        )),
    }
}

fn tokenize_with_quotes(input: &str) -> Result<Vec<String>, AdbServiceError> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut quote_char: Option<char> = None;

    for ch in input.chars() {
        match quote_char {
            Some(q) if ch == q => {
                quote_char = None;
            }
            Some(_) => {
                current.push(ch);
            }
            None if ch == '"' || ch == '\'' => {
                quote_char = Some(ch);
            }
            None if ch.is_whitespace() => {
                if !current.is_empty() {
                    tokens.push(std::mem::take(&mut current));
                }
            }
            None => {
                current.push(ch);
            }
        }
    }

    if quote_char.is_some() {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "Comillas sin cerrar en el comando.",
            None,
        ));
    }

    if !current.is_empty() {
        tokens.push(current);
    }

    Ok(tokens)
}

/// Parses user input in Full Control (unrestricted) mode, preserving quotes
/// while guarding against interactive hanging commands.
pub fn validate_unrestricted_command(
    input: &str,
) -> Result<TerminalParsedCommand, AdbServiceError> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "Introduce un comando para ejecutar.",
            None,
        ));
    }

    if trimmed.contains('\0') || trimmed.contains('\n') || trimmed.contains('\r') {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "El comando contiene saltos de línea o caracteres nulos no permitidos.",
            None,
        ));
    }

    let mut tokens = tokenize_with_quotes(trimmed)?;
    if tokens.is_empty() {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "Comando vacío.",
            None,
        ));
    }

    let had_adb_prefix = tokens[0].eq_ignore_ascii_case("adb");
    if had_adb_prefix {
        tokens.remove(0);
        if tokens.is_empty() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Especifica un subcomando después de 'adb'.",
                None,
            ));
        }
    }

    let first_lower = tokens[0].to_ascii_lowercase();
    if first_lower == "help" {
        return Ok(TerminalParsedCommand::Help);
    }
    if first_lower == "clear" || first_lower == "cls" {
        return Ok(TerminalParsedCommand::Clear);
    }

    if first_lower == "shell" {
        tokens.remove(0);
        if tokens.is_empty() {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "El shell interactivo sin argumentos bloquearía la consola. Escribe el comando a ejecutar (ej. 'adb shell input text \"154\"').",
                None,
            ));
        }
        return check_non_blocking_shell(tokens);
    }

    const HOST_VERBS: &[&str] = &[
        "devices",
        "version",
        "connect",
        "disconnect",
        "pair",
        "tcpip",
        "usb",
        "reboot",
        "get-state",
        "get-serialno",
        "start-server",
        "kill-server",
        "forward",
        "reverse",
    ];

    if HOST_VERBS.contains(&first_lower.as_str()) {
        if first_lower == "wait-for-device" {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "Comando bloqueante no soportado en la consola.",
                None,
            ));
        }
        return Ok(TerminalParsedCommand::AdbDirect(tokens));
    }

    check_non_blocking_shell(tokens)
}

fn check_non_blocking_shell(tokens: Vec<String>) -> Result<TerminalParsedCommand, AdbServiceError> {
    if tokens[0].eq_ignore_ascii_case("logcat") && !tokens.iter().any(|t| t == "-d" || t == "-t") {
        return Err(AdbServiceError::new(
            AdbErrorCode::ExecutionFailed,
            "Usa 'logcat -d' o 'logcat -d -t 200' para evitar que la consola quede bloqueada.",
            None,
        ));
    }
    Ok(TerminalParsedCommand::AdbShell(tokens))
}

fn is_safe_identifier(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 200
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_whitelisted_diagnostic_commands() {
        assert_eq!(
            validate_and_parse_command("devices").unwrap(),
            TerminalParsedCommand::AdbDirect(vec!["devices".to_string()])
        );
        assert_eq!(
            validate_and_parse_command("adb devices -l").unwrap(),
            TerminalParsedCommand::AdbDirect(vec!["devices".to_string(), "-l".to_string()])
        );
        assert_eq!(
            validate_and_parse_command("getprop ro.build.version.release").unwrap(),
            TerminalParsedCommand::AdbShell(vec![
                "getprop".to_string(),
                "ro.build.version.release".to_string()
            ])
        );
        assert_eq!(
            validate_and_parse_command("wm size").unwrap(),
            TerminalParsedCommand::AdbShell(vec!["wm".to_string(), "size".to_string()])
        );
        assert_eq!(
            validate_and_parse_command("dumpsys battery").unwrap(),
            TerminalParsedCommand::AdbShell(vec!["dumpsys".to_string(), "battery".to_string()])
        );
        assert_eq!(
            validate_and_parse_command("df -h /data").unwrap(),
            TerminalParsedCommand::AdbShell(vec![
                "df".to_string(),
                "-h".to_string(),
                "/data".to_string()
            ])
        );
        assert_eq!(
            validate_and_parse_command("pm list packages -3").unwrap(),
            TerminalParsedCommand::AdbShell(vec![
                "pm".to_string(),
                "list".to_string(),
                "packages".to_string(),
                "-3".to_string()
            ])
        );
        assert_eq!(
            validate_and_parse_command("cat /proc/meminfo").unwrap(),
            TerminalParsedCommand::AdbShell(vec!["cat".to_string(), "/proc/meminfo".to_string()])
        );
        assert_eq!(
            validate_and_parse_command("logcat -d -t 200").unwrap(),
            TerminalParsedCommand::AdbShell(vec![
                "logcat".to_string(),
                "-d".to_string(),
                "-t".to_string(),
                "200".to_string()
            ])
        );
        assert_eq!(
            validate_and_parse_command("help").unwrap(),
            TerminalParsedCommand::Help
        );
        assert_eq!(
            validate_and_parse_command("clear").unwrap(),
            TerminalParsedCommand::Clear
        );
    }

    #[test]
    fn strictly_rejects_shell_metacharacters_and_pipelines() {
        assert!(validate_and_parse_command("getprop; rm -rf /").is_err());
        assert!(validate_and_parse_command("getprop && reboot").is_err());
        assert!(validate_and_parse_command("cat /proc/meminfo | grep MemTotal").is_err());
        assert!(validate_and_parse_command("dumpsys battery > /sdcard/out.txt").is_err());
        assert!(validate_and_parse_command("wm size `whoami`").is_err());
        assert!(validate_and_parse_command("dumpsys $USER").is_err());
    }

    #[test]
    fn strictly_rejects_unapproved_commands() {
        assert!(validate_and_parse_command("rm -rf /sdcard").is_err());
        assert!(validate_and_parse_command("sh").is_err());
        assert!(validate_and_parse_command("su").is_err());
        assert!(validate_and_parse_command("reboot").is_err()); // reboot is only allowed via structured actions with confirmation
        assert!(validate_and_parse_command("install app.apk").is_err());
    }

    #[test]
    fn accepts_unrestricted_commands_with_quotes_and_blocks_interactive_hangs() {
        assert_eq!(
            validate_unrestricted_command("adb shell input text \"154\"").unwrap(),
            TerminalParsedCommand::AdbShell(vec![
                "input".to_string(),
                "text".to_string(),
                "154".to_string(),
            ])
        );
        assert_eq!(
            validate_unrestricted_command("adb shell input text 'hola mundo'").unwrap(),
            TerminalParsedCommand::AdbShell(vec![
                "input".to_string(),
                "text".to_string(),
                "hola mundo".to_string(),
            ])
        );
        assert!(validate_unrestricted_command("adb shell").is_err());
        assert!(validate_unrestricted_command("adb logcat").is_err());
    }
}
