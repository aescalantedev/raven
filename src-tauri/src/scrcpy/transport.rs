use crate::process::external_runner::{AdbErrorCode, AdbServiceError, run_adb_command};
use crate::scrcpy::protocol::{read_device_meta, read_dummy_byte, read_video_codec_header};
use crate::services::adb_parser::validate_serial;
use std::net::TcpListener;
use std::path::Path;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::net::TcpStream;

const ADB_FORWARD_TIMEOUT_MS: u64 = 5_000;
const TUNNEL_CONNECT_TIMEOUT_MS: u64 = 7_500;
const TUNNEL_RETRY_INTERVAL_MS: u64 = 85;

/// Connected TCP sockets and initial handshake metadata for an active `scrcpy-server` v5.0.1 session.
pub struct ScrcpyConnectedTransport {
    pub local_port: u16,
    pub scid_hex: String,
    pub device_name: String,
    pub codec_id: u32,
    pub video_stream: TcpStream,
    pub control_stream: TcpStream,
}

pub struct ScrcpyTransport;

impl ScrcpyTransport {
    /// Generates a positive 31-bit SCID formatted as 8 lowercase hex characters (e.g. `"1a2b3c4d"`).
    pub fn generate_scid_hex() -> String {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.subsec_nanos() ^ (d.as_secs() as u32))
            .unwrap_or(0x1234_5678);
        let scid = (nanos & 0x7FFF_FFFF).max(1);
        format!("{scid:08x}")
    }

    /// Allocates an ephemeral free TCP port on `127.0.0.1`.
    pub fn allocate_free_local_port() -> Result<u16, AdbServiceError> {
        let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo reservar un puerto local libre para el túnel de vídeo.",
                Some(e.to_string()),
            )
        })?;
        let port = listener
            .local_addr()
            .map_err(|e| {
                AdbServiceError::new(
                    AdbErrorCode::ExecutionFailed,
                    "No se pudo consultar el puerto local asignado.",
                    Some(e.to_string()),
                )
            })?
            .port();
        drop(listener);
        Ok(port)
    }

    /// Establishes `adb -s <serial> forward tcp:<local_port> localabstract:scrcpy_<scid_hex>`.
    pub async fn setup_tunnel_forward(
        adb_binary: &Path,
        serial: &str,
        local_port: u16,
        scid_hex: &str,
    ) -> Result<(), AdbServiceError> {
        let valid_serial = validate_serial(serial)?;
        let local_spec = format!("tcp:{local_port}");
        let remote_spec = format!("localabstract:scrcpy_{scid_hex}");

        let forward_args = [
            "-s",
            valid_serial.as_str(),
            "forward",
            local_spec.as_str(),
            remote_spec.as_str(),
        ];
        let output = run_adb_command(adb_binary, &forward_args, ADB_FORWARD_TIMEOUT_MS).await?;

        if output.exit_code != Some(0) {
            return Err(AdbServiceError::new(
                AdbErrorCode::ExecutionFailed,
                "No se pudo crear el túnel ADB hacia scrcpy-server.",
                Some(output.stderr.trim().to_string()),
            ));
        }

        Ok(())
    }

    /// Removes `adb -s <serial> forward --remove tcp:<local_port>` cleanly.
    pub async fn remove_tunnel_forward(adb_binary: &Path, serial: &str, local_port: u16) {
        if let Ok(valid_serial) = validate_serial(serial) {
            let local_spec = format!("tcp:{local_port}");
            let remove_args = [
                "-s",
                valid_serial.as_str(),
                "forward",
                "--remove",
                local_spec.as_str(),
            ];
            let _ = run_adb_command(adb_binary, &remove_args, 3_000).await;
        }
    }

    /// Connects the Video Socket and Control Socket in the exact order expected by `DesktopConnection.open`
    /// in `scrcpy-server` v5.0.1 (`video=true`, `audio=false`, `control=true`, `tunnel_forward=true`),
    /// then reads the 64-byte device metadata and 4-byte codec header.
    pub async fn connect_streams(
        local_port: u16,
        scid_hex: &str,
    ) -> Result<ScrcpyConnectedTransport, AdbServiceError> {
        let addr = format!("127.0.0.1:{local_port}");
        let deadline = Instant::now() + Duration::from_millis(TUNNEL_CONNECT_TIMEOUT_MS);

        // 1. Connect Video Socket and wait for the 0x00 dummy byte confirming `scrcpy-server` accepted the socket
        let mut video_stream = loop {
            if Instant::now() >= deadline {
                return Err(AdbServiceError::new(
                    AdbErrorCode::CommandTimeout,
                    "Tiempo de espera agotado al conectar con scrcpy-server en el dispositivo.",
                    Some(
                        "El servidor en Android no respondió al túnel TCP dentro del tiempo límite."
                            .to_string(),
                    ),
                ));
            }

            match TcpStream::connect(&addr).await {
                Ok(mut stream) => {
                    let _ = stream.set_nodelay(true);
                    match tokio::time::timeout(
                        Duration::from_millis(450),
                        read_dummy_byte(&mut stream),
                    )
                    .await
                    {
                        Ok(Ok(())) => break stream,
                        _ => {
                            tokio::time::sleep(Duration::from_millis(TUNNEL_RETRY_INTERVAL_MS))
                                .await;
                        }
                    }
                }
                Err(_) => {
                    tokio::time::sleep(Duration::from_millis(TUNNEL_RETRY_INTERVAL_MS)).await;
                }
            }
        };

        // 2. Connect Control Socket immediately after the Video Socket is accepted
        let control_stream = TcpStream::connect(&addr).await.map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ConnectionFailed,
                "No se pudo conectar el canal de control de scrcpy-server.",
                Some(e.to_string()),
            )
        })?;
        let _ = control_stream.set_nodelay(true);

        // 3. Read 64-byte device metadata and 4-byte video codec header ("h264") on the Video Socket
        let device_name = tokio::time::timeout(
            Duration::from_millis(3_500),
            read_device_meta(&mut video_stream),
        )
        .await
        .map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::CommandTimeout,
                "Tiempo de espera agotado al leer metadatos de scrcpy-server.",
                None,
            )
        })?
        .map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ConnectionFailed,
                "Error de protocolo al leer el nombre del dispositivo desde scrcpy-server.",
                Some(e.to_string()),
            )
        })?;

        let codec_id = tokio::time::timeout(
            Duration::from_millis(3_500),
            read_video_codec_header(&mut video_stream),
        )
        .await
        .map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::CommandTimeout,
                "Tiempo de espera agotado al leer la cabecera de códec de scrcpy-server.",
                None,
            )
        })?
        .map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ConnectionFailed,
                "Error de protocolo al validar el códec de vídeo.",
                Some(e.to_string()),
            )
        })?;

        Ok(ScrcpyConnectedTransport {
            local_port,
            scid_hex: scid_hex.to_string(),
            device_name,
            codec_id,
            video_stream,
            control_stream,
        })
    }

    /// Connects a single Video Socket for streams where `control=false` (e.g. camera stream).
    pub async fn connect_video_only_stream(
        local_port: u16,
    ) -> Result<(String, u32, TcpStream), AdbServiceError> {
        let addr = format!("127.0.0.1:{local_port}");
        let deadline = Instant::now() + Duration::from_millis(TUNNEL_CONNECT_TIMEOUT_MS);

        let mut video_stream = loop {
            if Instant::now() >= deadline {
                return Err(AdbServiceError::new(
                    AdbErrorCode::CommandTimeout,
                    "Tiempo de espera agotado al conectar con scrcpy-server para la cámara.",
                    Some("El servidor en Android no respondió al túnel TCP de cámara dentro del tiempo límite.".to_string()),
                ));
            }

            match TcpStream::connect(&addr).await {
                Ok(mut stream) => {
                    let _ = stream.set_nodelay(true);
                    match tokio::time::timeout(
                        Duration::from_millis(450),
                        read_dummy_byte(&mut stream),
                    )
                    .await
                    {
                        Ok(Ok(())) => break stream,
                        _ => {
                            tokio::time::sleep(Duration::from_millis(TUNNEL_RETRY_INTERVAL_MS))
                                .await;
                        }
                    }
                }
                Err(_) => {
                    tokio::time::sleep(Duration::from_millis(TUNNEL_RETRY_INTERVAL_MS)).await;
                }
            }
        };

        let device_name = tokio::time::timeout(
            Duration::from_millis(3_500),
            read_device_meta(&mut video_stream),
        )
        .await
        .map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::CommandTimeout,
                "Tiempo de espera agotado al leer metadatos de cámara.",
                None,
            )
        })?
        .map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ConnectionFailed,
                "Error de protocolo al leer datos del dispositivo de cámara.",
                Some(e.to_string()),
            )
        })?;

        let codec_id = tokio::time::timeout(
            Duration::from_millis(3_500),
            read_video_codec_header(&mut video_stream),
        )
        .await
        .map_err(|_| {
            AdbServiceError::new(
                AdbErrorCode::CommandTimeout,
                "Tiempo de espera agotado al leer códec de cámara.",
                None,
            )
        })?
        .map_err(|e| {
            AdbServiceError::new(
                AdbErrorCode::ConnectionFailed,
                "Error de protocolo al validar el códec de vídeo de cámara.",
                Some(e.to_string()),
            )
        })?;

        Ok((device_name, codec_id, video_stream))
    }
}
