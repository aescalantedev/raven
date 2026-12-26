use crate::scrcpy::version::{
    CODEC_ID_H264, DEVICE_NAME_FIELD_LENGTH, INJECT_TEXT_MAX_BYTES, MAX_VIDEO_PACKET_SIZE,
    PACKET_FLAG_CONFIG, PACKET_FLAG_KEY_FRAME, PACKET_FLAG_SESSION, PACKET_PTS_MASK,
};
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncRead, AsyncReadExt};

/// Errors produced by the binary protocol framing or control message serializer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProtocolError {
    UnexpectedEof(String),
    InvalidDummyByte(u8),
    UnsupportedCodec(u32),
    InvalidSessionDimensions { width: u32, height: u32 },
    PacketTooLarge(usize),
    InvalidControlInput(String),
    IoError(String),
}

impl std::fmt::Display for ProtocolError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::UnexpectedEof(ctx) => write!(f, "Conexión cerrada inesperadamente ({ctx})."),
            Self::InvalidDummyByte(b) => {
                write!(
                    f,
                    "Byte inicial de túnel inválido: 0x{b:02x} (se esperaba 0x00)."
                )
            }
            Self::UnsupportedCodec(id) => {
                write!(f, "Códec de vídeo no soportado por el visor: 0x{id:08x}.")
            }
            Self::InvalidSessionDimensions { width, height } => {
                write!(
                    f,
                    "Dimensiones de vídeo inválidas reportadas por el servidor: {width}x{height}."
                )
            }
            Self::PacketTooLarge(size) => {
                write!(
                    f,
                    "El tamaño del paquete ({size} bytes) excede el límite de seguridad."
                )
            }
            Self::InvalidControlInput(msg) => write!(f, "Entrada de control inválida: {msg}"),
            Self::IoError(msg) => write!(f, "Error de lectura/escritura en protocolo: {msg}"),
        }
    }
}

/// Raw video packet demuxed from `scrcpy-server` v5.0.1.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RawVideoPacket {
    pub pts_us: u64,
    pub is_config: bool,
    pub is_key_frame: bool,
    pub data: Vec<u8>,
}

/// Stream event demuxed from the video socket in `scrcpy-server` v5.0.1.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ScrcpyStreamEvent {
    /// Emitted at stream start and whenever the display rotates or resizes (`PACKET_FLAG_SESSION`).
    SessionMeta {
        width: u32,
        height: u32,
        reset: bool,
    },
    /// Encoded video packet (config SPS/PPS or video frame).
    VideoPacket(RawVideoPacket),
}

/// Reads the 1-byte dummy confirmation (`0x00`) sent on the first socket when `tunnel_forward=true`.
pub async fn read_dummy_byte<R: AsyncRead + Unpin>(reader: &mut R) -> Result<(), ProtocolError> {
    let mut buf = [0u8; 1];
    reader.read_exact(&mut buf).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::UnexpectedEof {
            ProtocolError::UnexpectedEof("esperando byte de confirmación del servidor".to_string())
        } else {
            ProtocolError::IoError(e.to_string())
        }
    })?;

    if buf[0] != 0x00 {
        return Err(ProtocolError::InvalidDummyByte(buf[0]));
    }
    Ok(())
}

/// Reads the 64-byte UTF-8 zero-padded device name sent by `DesktopConnection.sendDeviceMeta`.
pub async fn read_device_meta<R: AsyncRead + Unpin>(
    reader: &mut R,
) -> Result<String, ProtocolError> {
    let mut buf = [0u8; DEVICE_NAME_FIELD_LENGTH];
    reader.read_exact(&mut buf).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::UnexpectedEof {
            ProtocolError::UnexpectedEof("leyendo metadatos del dispositivo".to_string())
        } else {
            ProtocolError::IoError(e.to_string())
        }
    })?;

    let end = buf
        .iter()
        .position(|&b| b == 0)
        .unwrap_or(DEVICE_NAME_FIELD_LENGTH);
    Ok(String::from_utf8_lossy(&buf[..end]).trim().to_string())
}

/// Reads the 4-byte codec identifier sent by `Streamer.writeVideoHeader` in `scrcpy-server` v5.0.1.
pub async fn read_video_codec_header<R: AsyncRead + Unpin>(
    reader: &mut R,
) -> Result<u32, ProtocolError> {
    let mut buf = [0u8; 4];
    reader.read_exact(&mut buf).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::UnexpectedEof {
            ProtocolError::UnexpectedEof("leyendo cabecera de códec de vídeo".to_string())
        } else {
            ProtocolError::IoError(e.to_string())
        }
    })?;

    let codec_id = u32::from_be_bytes(buf);
    if codec_id != CODEC_ID_H264 {
        return Err(ProtocolError::UnsupportedCodec(codec_id));
    }

    Ok(codec_id)
}

/// Reads the next 12-byte header from `Streamer` (v5.0.1) and returns either a `SessionMeta` event
/// (when `PACKET_FLAG_SESSION` bit 63 is set) or a `VideoPacket` with its payload.
pub async fn read_next_stream_event<R: AsyncRead + Unpin>(
    reader: &mut R,
) -> Result<ScrcpyStreamEvent, ProtocolError> {
    let mut header = [0u8; 12];
    reader.read_exact(&mut header).await.map_err(|e| {
        if e.kind() == std::io::ErrorKind::UnexpectedEof {
            ProtocolError::UnexpectedEof("fin del flujo de vídeo".to_string())
        } else {
            ProtocolError::IoError(e.to_string())
        }
    })?;

    let first_u64 = u64::from_be_bytes([
        header[0], header[1], header[2], header[3], header[4], header[5], header[6], header[7],
    ]);

    // Check `PACKET_FLAG_SESSION` (bit 63 = 0x8000_0000_0000_0000)
    if (first_u64 & PACKET_FLAG_SESSION) != 0 {
        let session_flags = u32::from_be_bytes([header[0], header[1], header[2], header[3]]);
        let width = u32::from_be_bytes([header[4], header[5], header[6], header[7]]);
        let height = u32::from_be_bytes([header[8], header[9], header[10], header[11]]);
        let reset = (session_flags & 1) != 0;

        if width == 0 || height == 0 || width > 16384 || height > 16384 {
            return Err(ProtocolError::InvalidSessionDimensions { width, height });
        }

        return Ok(ScrcpyStreamEvent::SessionMeta {
            width,
            height,
            reset,
        });
    }

    let is_config = (first_u64 & PACKET_FLAG_CONFIG) != 0;
    let is_key_frame = (first_u64 & PACKET_FLAG_KEY_FRAME) != 0;
    let pts_us = if is_config {
        0
    } else {
        first_u64 & PACKET_PTS_MASK
    };

    let packet_size = u32::from_be_bytes([header[8], header[9], header[10], header[11]]) as usize;
    if packet_size > MAX_VIDEO_PACKET_SIZE {
        return Err(ProtocolError::PacketTooLarge(packet_size));
    }

    let mut payload = vec![0u8; packet_size];
    if packet_size > 0 {
        reader.read_exact(&mut payload).await.map_err(|e| {
            if e.kind() == std::io::ErrorKind::UnexpectedEof {
                ProtocolError::UnexpectedEof("lectura incompleta de paquete de vídeo".to_string())
            } else {
                ProtocolError::IoError(e.to_string())
            }
        })?;
    }

    Ok(ScrcpyStreamEvent::VideoPacket(RawVideoPacket {
        pts_us,
        is_config,
        is_key_frame,
        data: payload,
    }))
}

// ============================================================================
// CONTROL PROTOCOL SERIALIZATION (`ControlMessage` / `ControlMessageReader` v5.0.1)
// ============================================================================

pub const CONTROL_TYPE_INJECT_KEYCODE: u8 = 0;
pub const CONTROL_TYPE_INJECT_TEXT: u8 = 1;
pub const CONTROL_TYPE_INJECT_TOUCH_EVENT: u8 = 2;
pub const CONTROL_TYPE_INJECT_SCROLL_EVENT: u8 = 3;
pub const CONTROL_TYPE_BACK_OR_SCREEN_ON: u8 = 4;
pub const CONTROL_TYPE_EXPAND_NOTIFICATION_PANEL: u8 = 5;
pub const CONTROL_TYPE_EXPAND_SETTINGS_PANEL: u8 = 6;
pub const CONTROL_TYPE_COLLAPSE_PANELS: u8 = 7;
pub const CONTROL_TYPE_SET_DISPLAY_POWER: u8 = 10;
pub const CONTROL_TYPE_ROTATE_DEVICE: u8 = 11;
pub const CONTROL_TYPE_RESET_VIDEO: u8 = 17;

/// Scrcpy pointer IDs for input simulation.
/// `POINTER_ID_GENERIC_FINGER` simulates `SOURCE_TOUCHSCREEN` (finger taps/drags),
/// supported natively by all Android apps, views, and mobile games.
pub const POINTER_ID_MOUSE: i64 = -1;
pub const POINTER_ID_GENERIC_FINGER: i64 = -2;

/// Android `MotionEvent` action constants.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TouchAction {
    Down,
    Up,
    Move,
    HoverMove,
}

impl TouchAction {
    pub fn as_android_byte(self) -> u8 {
        match self {
            Self::Down => 0,
            Self::Up => 1,
            Self::Move => 2,
            Self::HoverMove => 7,
        }
    }
}

/// Android `KeyEvent` action constants.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KeyAction {
    Down,
    Up,
}

impl KeyAction {
    pub fn as_android_byte(self) -> u8 {
        match self {
            Self::Down => 0,
            Self::Up => 1,
        }
    }
}

/// Device coordinate mapped to the current video frame dimensions.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DevicePosition {
    pub x: i32,
    pub y: i32,
    pub screen_width: u16,
    pub screen_height: u16,
}

/// Maps normalized or pixel coordinates from the frontend viewer container into device coordinates,
/// accounting for letterboxing/pillarboxing bars around the active video area.
pub fn map_viewer_to_device_position(
    pointer_x: f64,
    pointer_y: f64,
    container_width: f64,
    container_height: f64,
    video_width: u32,
    video_height: u32,
) -> Result<DevicePosition, ProtocolError> {
    if container_width <= 0.0 || container_height <= 0.0 {
        return Err(ProtocolError::InvalidControlInput(
            "Las dimensiones del contenedor del visor deben ser mayores a cero.".to_string(),
        ));
    }
    if video_width == 0 || video_height == 0 || video_width > 65535 || video_height > 65535 {
        return Err(ProtocolError::InvalidControlInput(
            "Las dimensiones del vídeo no son válidas para el mapeo de coordenadas.".to_string(),
        ));
    }

    let video_aspect = (video_width as f64) / (video_height as f64);
    let container_aspect = container_width / container_height;

    let (rendered_w, rendered_h, offset_x, offset_y) = if container_aspect > video_aspect {
        // Pillarboxed (bars on left and right)
        let h = container_height;
        let w = h * video_aspect;
        let ox = (container_width - w) * 0.5;
        (w, h, ox, 0.0)
    } else {
        // Letterboxed (bars on top and bottom)
        let w = container_width;
        let h = w / video_aspect;
        let oy = (container_height - h) * 0.5;
        (w, h, 0.0, oy)
    };

    let rel_x = ((pointer_x - offset_x) / rendered_w).clamp(0.0, 1.0);
    let rel_y = ((pointer_y - offset_y) / rendered_h).clamp(0.0, 1.0);

    let max_x = (video_width as i32) - 1;
    let max_y = (video_height as i32) - 1;

    let dev_x = ((rel_x * (video_width as f64)).floor() as i32).clamp(0, max_x);
    let dev_y = ((rel_y * (video_height as f64)).floor() as i32).clamp(0, max_y);

    Ok(DevicePosition {
        x: dev_x,
        y: dev_y,
        screen_width: video_width as u16,
        screen_height: video_height as u16,
    })
}

/// High-level control command sent from React or internal session manager to `scrcpy-server`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum ScrcpyControlCommand {
    Touch {
        action: TouchAction,
        pointer_id: i64,
        position: DevicePosition,
        pressure: f32,
        action_button: i32,
        buttons: i32,
    },
    Scroll {
        position: DevicePosition,
        h_scroll: f32,
        v_scroll: f32,
        buttons: i32,
    },
    Keycode {
        action: KeyAction,
        keycode: i32,
        repeat: i32,
        meta_state: i32,
    },
    Text {
        text: String,
    },
    BackOrScreenOn {
        action: KeyAction,
    },
    ExpandNotificationPanel,
    ExpandSettingsPanel,
    CollapsePanels,
    SetDisplayPower {
        on: bool,
    },
    RotateDevice,
    ResetVideo,
}

fn write_position(buf: &mut Vec<u8>, pos: DevicePosition) {
    buf.extend_from_slice(&pos.x.to_be_bytes());
    buf.extend_from_slice(&pos.y.to_be_bytes());
    buf.extend_from_slice(&pos.screen_width.to_be_bytes());
    buf.extend_from_slice(&pos.screen_height.to_be_bytes());
}

fn float_to_u16_fixed_point(val: f32) -> u16 {
    let clamped = val.clamp(0.0, 1.0);
    if clamped >= 1.0 {
        0xFFFF
    } else {
        (clamped * 65536.0) as u16
    }
}

fn float_to_i16_fixed_point(val: f32) -> i16 {
    let clamped = val.clamp(-1.0, 1.0);
    let scaled = (clamped * 32768.0).round();
    scaled.clamp(-32768.0, 32767.0) as i16
}

/// Serializes a `ScrcpyControlCommand` into the exact binary wire format expected by
/// `ControlMessageReader.java` in `scrcpy-server` v5.0.1.
pub fn serialize_control_command(cmd: &ScrcpyControlCommand) -> Result<Vec<u8>, ProtocolError> {
    match cmd {
        ScrcpyControlCommand::Touch {
            action,
            pointer_id,
            position,
            pressure,
            action_button,
            buttons,
        } => {
            let mut buf = Vec::with_capacity(32);
            buf.push(CONTROL_TYPE_INJECT_TOUCH_EVENT);
            buf.push(action.as_android_byte());
            buf.extend_from_slice(&pointer_id.to_be_bytes());
            write_position(&mut buf, *position);
            let u16_pressure = if *action == TouchAction::Up {
                0u16
            } else {
                float_to_u16_fixed_point(*pressure)
            };
            buf.extend_from_slice(&u16_pressure.to_be_bytes());
            buf.extend_from_slice(&action_button.to_be_bytes());
            buf.extend_from_slice(&buttons.to_be_bytes());
            Ok(buf)
        }
        ScrcpyControlCommand::Scroll {
            position,
            h_scroll,
            v_scroll,
            buttons,
        } => {
            let mut buf = Vec::with_capacity(21);
            buf.push(CONTROL_TYPE_INJECT_SCROLL_EVENT);
            write_position(&mut buf, *position);
            buf.extend_from_slice(&float_to_i16_fixed_point(*h_scroll).to_be_bytes());
            buf.extend_from_slice(&float_to_i16_fixed_point(*v_scroll).to_be_bytes());
            buf.extend_from_slice(&buttons.to_be_bytes());
            Ok(buf)
        }
        ScrcpyControlCommand::Keycode {
            action,
            keycode,
            repeat,
            meta_state,
        } => {
            let mut buf = Vec::with_capacity(14);
            buf.push(CONTROL_TYPE_INJECT_KEYCODE);
            buf.push(action.as_android_byte());
            buf.extend_from_slice(&keycode.to_be_bytes());
            buf.extend_from_slice(&repeat.to_be_bytes());
            buf.extend_from_slice(&meta_state.to_be_bytes());
            Ok(buf)
        }
        ScrcpyControlCommand::Text { text } => {
            if text.is_empty() {
                return Err(ProtocolError::InvalidControlInput(
                    "El texto a inyectar no puede estar vacío.".to_string(),
                ));
            }
            let bytes = text.as_bytes();
            let capped_len = bytes.len().min(INJECT_TEXT_MAX_BYTES);
            let slice = &bytes[..capped_len];
            let mut buf = Vec::with_capacity(5 + slice.len());
            buf.push(CONTROL_TYPE_INJECT_TEXT);
            buf.extend_from_slice(&(slice.len() as u32).to_be_bytes());
            buf.extend_from_slice(slice);
            Ok(buf)
        }
        ScrcpyControlCommand::BackOrScreenOn { action } => Ok(vec![
            CONTROL_TYPE_BACK_OR_SCREEN_ON,
            action.as_android_byte(),
        ]),
        ScrcpyControlCommand::ExpandNotificationPanel => {
            Ok(vec![CONTROL_TYPE_EXPAND_NOTIFICATION_PANEL])
        }
        ScrcpyControlCommand::ExpandSettingsPanel => Ok(vec![CONTROL_TYPE_EXPAND_SETTINGS_PANEL]),
        ScrcpyControlCommand::CollapsePanels => Ok(vec![CONTROL_TYPE_COLLAPSE_PANELS]),
        ScrcpyControlCommand::SetDisplayPower { on } => Ok(vec![
            CONTROL_TYPE_SET_DISPLAY_POWER,
            if *on { 1 } else { 0 },
        ]),
        ScrcpyControlCommand::RotateDevice => Ok(vec![CONTROL_TYPE_ROTATE_DEVICE]),
        ScrcpyControlCommand::ResetVideo => Ok(vec![CONTROL_TYPE_RESET_VIDEO]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[tokio::test]
    async fn reads_headers_session_meta_and_video_packets() {
        let mut stream = Vec::new();
        // 1. Dummy byte (0x00)
        stream.push(0x00);
        // 2. 64-byte device name ("Xiaomi 15T" padded with zeros)
        let mut name_buf = [0u8; 64];
        let name_bytes = b"Xiaomi 15T";
        name_buf[..name_bytes.len()].copy_from_slice(name_bytes);
        stream.extend_from_slice(&name_buf);
        // 3. 4-byte codec header ("h264" = 0x68323634)
        stream.extend_from_slice(&CODEC_ID_H264.to_be_bytes());
        // 4. 12-byte SessionMeta (flags = 0x80000000, width = 1080, height = 2400)
        stream.extend_from_slice(&0x8000_0000u32.to_be_bytes());
        stream.extend_from_slice(&1080u32.to_be_bytes());
        stream.extend_from_slice(&2400u32.to_be_bytes());
        // 5. 12-byte Config Packet (PACKET_FLAG_CONFIG = 0x4000000000000000, size = 4)
        stream.extend_from_slice(&PACKET_FLAG_CONFIG.to_be_bytes());
        stream.extend_from_slice(&4u32.to_be_bytes());
        stream.extend_from_slice(&[0x00, 0x00, 0x00, 0x01]);
        // 6. 12-byte Keyframe Packet (PACKET_FLAG_KEY_FRAME | pts=12345, size = 3)
        let kf_pts = PACKET_FLAG_KEY_FRAME | 12345u64;
        stream.extend_from_slice(&kf_pts.to_be_bytes());
        stream.extend_from_slice(&3u32.to_be_bytes());
        stream.extend_from_slice(&[0x65, 0x88, 0x84]);

        let mut reader = Cursor::new(stream);
        read_dummy_byte(&mut reader).await.unwrap();
        let dev_name = read_device_meta(&mut reader).await.unwrap();
        assert_eq!(dev_name, "Xiaomi 15T");

        let codec = read_video_codec_header(&mut reader).await.unwrap();
        assert_eq!(codec, CODEC_ID_H264);

        let ev1 = read_next_stream_event(&mut reader).await.unwrap();
        assert_eq!(
            ev1,
            ScrcpyStreamEvent::SessionMeta {
                width: 1080,
                height: 2400,
                reset: false
            }
        );

        let ev2 = read_next_stream_event(&mut reader).await.unwrap();
        assert_eq!(
            ev2,
            ScrcpyStreamEvent::VideoPacket(RawVideoPacket {
                pts_us: 0,
                is_config: true,
                is_key_frame: false,
                data: vec![0x00, 0x00, 0x00, 0x01],
            })
        );

        let ev3 = read_next_stream_event(&mut reader).await.unwrap();
        assert_eq!(
            ev3,
            ScrcpyStreamEvent::VideoPacket(RawVideoPacket {
                pts_us: 12345,
                is_config: false,
                is_key_frame: true,
                data: vec![0x65, 0x88, 0x84],
            })
        );
    }

    #[tokio::test]
    async fn handles_partial_socket_reads_and_unexpected_disconnects() {
        let (mut client, mut server) = tokio::io::duplex(64);

        // Write a 12-byte frame header and 6-byte payload in tiny 2-byte chunks
        tokio::spawn(async move {
            use tokio::io::AsyncWriteExt;
            let mut full = Vec::new();
            let pts_flags = PACKET_FLAG_KEY_FRAME | 500u64;
            full.extend_from_slice(&pts_flags.to_be_bytes());
            full.extend_from_slice(&6u32.to_be_bytes());
            full.extend_from_slice(&[1, 2, 3, 4, 5, 6]);

            for chunk in full.chunks(2) {
                server.write_all(chunk).await.unwrap();
            }
            // Then write only 5 bytes of the next 12-byte header and drop socket (simulating disconnect)
            server.write_all(&[0, 0, 0, 0, 1]).await.unwrap();
        });

        let ev = read_next_stream_event(&mut client).await.unwrap();
        assert_eq!(
            ev,
            ScrcpyStreamEvent::VideoPacket(RawVideoPacket {
                pts_us: 500,
                is_config: false,
                is_key_frame: true,
                data: vec![1, 2, 3, 4, 5, 6],
            })
        );

        // Next read should detect UnexpectedEof cleanly
        let err = read_next_stream_event(&mut client).await.unwrap_err();
        assert!(matches!(err, ProtocolError::UnexpectedEof(_)));
    }

    #[test]
    fn maps_viewer_coordinates_with_letterboxing_and_pillarboxing() {
        // Container is 400x800, video is 1080x2400 (aspect 0.45 vs container 0.5 -> pillarboxed!)
        // Rendered height = 800, rendered width = 800 * 0.45 = 360, horizontal offset = (400 - 360) / 2 = 20px
        let center_pos =
            map_viewer_to_device_position(200.0, 400.0, 400.0, 800.0, 1080, 2400).unwrap();
        assert_eq!(center_pos.x, 540);
        assert_eq!(center_pos.y, 1200);
        assert_eq!(center_pos.screen_width, 1080);
        assert_eq!(center_pos.screen_height, 2400);

        // Click inside left black bar (x = 5.0 < 20.0) clamps safely to x = 0
        let left_bar_pos =
            map_viewer_to_device_position(5.0, 10.0, 400.0, 800.0, 1080, 2400).unwrap();
        assert_eq!(left_bar_pos.x, 0);
    }

    #[test]
    fn serializes_touch_scroll_keycode_and_text_messages_accurately() {
        let pos = DevicePosition {
            x: 540,
            y: 1200,
            screen_width: 1080,
            screen_height: 2400,
        };

        let touch_bytes = serialize_control_command(&ScrcpyControlCommand::Touch {
            action: TouchAction::Down,
            pointer_id: -1,
            position: pos,
            pressure: 1.0,
            action_button: 1,
            buttons: 1,
        })
        .unwrap();
        assert_eq!(touch_bytes.len(), 32);
        assert_eq!(touch_bytes[0], CONTROL_TYPE_INJECT_TOUCH_EVENT);
        assert_eq!(touch_bytes[1], 0); // ACTION_DOWN

        let scroll_bytes = serialize_control_command(&ScrcpyControlCommand::Scroll {
            position: pos,
            h_scroll: 0.0,
            v_scroll: -0.5,
            buttons: 0,
        })
        .unwrap();
        assert_eq!(scroll_bytes.len(), 21);
        assert_eq!(scroll_bytes[0], CONTROL_TYPE_INJECT_SCROLL_EVENT);

        let key_bytes = serialize_control_command(&ScrcpyControlCommand::Keycode {
            action: KeyAction::Down,
            keycode: 3, // KEYCODE_HOME
            repeat: 0,
            meta_state: 0,
        })
        .unwrap();
        assert_eq!(key_bytes.len(), 14);
        assert_eq!(key_bytes[0], CONTROL_TYPE_INJECT_KEYCODE);

        let text_bytes = serialize_control_command(&ScrcpyControlCommand::Text {
            text: "Raven".to_string(),
        })
        .unwrap();
        assert_eq!(text_bytes.len(), 5 + 5);
        assert_eq!(text_bytes[0], CONTROL_TYPE_INJECT_TEXT);
        assert_eq!(&text_bytes[1..5], &(5u32.to_be_bytes()));
        assert_eq!(&text_bytes[5..], b"Raven");
    }
}
