/// Centralized protocol version and constants for `scrcpy-server`.
///
/// How to update the server version in the future:
/// 1. Replace `src-tauri/resources/scrcpy/scrcpy-server` with the new official server binary.
/// 2. Update `SCRCPY_SERVER_VERSION` below to match the exact version string expected by `Options.parse`.
/// 3. Verify `DesktopConnection`, `Streamer`, and `ControlMessage` constants in `protocol.rs`.
pub const SCRCPY_SERVER_VERSION: &str = "5.0.1";

/// Temporary path on the Android device where the server JAR is pushed before execution.
pub const SCRCPY_DEVICE_SERVER_PATH: &str = "/data/local/tmp/scrcpy-server-raven.jar";

/// Main Java entry point class inside `scrcpy-server`.
pub const SCRCPY_MAIN_CLASS: &str = "com.genymobile.scrcpy.Server";

/// Fixed byte length of the UTF-8 device name header sent by `DesktopConnection.sendDeviceMeta`.
pub const DEVICE_NAME_FIELD_LENGTH: usize = 64;

/// 4-byte ASCII codec identifier for H.264 (`"h264"` = `0x68323634`).
pub const CODEC_ID_H264: u32 = 0x6832_3634;

/// Bit 63 (`1 << 63`) in `Streamer.java` (v5.0.1): indicates a 12-byte session metadata header (`width`, `height`, `reset`).
pub const PACKET_FLAG_SESSION: u64 = 0x8000_0000_0000_0000;

/// Bit 62 (`1 << 62`) in `Streamer.java` (v5.0.1): indicates a codec configuration packet (SPS/PPS).
pub const PACKET_FLAG_CONFIG: u64 = 0x4000_0000_0000_0000;

/// Bit 61 (`1 << 61`) in `Streamer.java` (v5.0.1): indicates an IDR keyframe packet.
pub const PACKET_FLAG_KEY_FRAME: u64 = 0x2000_0000_0000_0000;

/// Mask for extracting the 61-bit presentation timestamp (`pts`) in microseconds.
pub const PACKET_PTS_MASK: u64 = 0x1FFF_FFFF_FFFF_FFFF;

/// Maximum allowed single video packet payload (16 MiB) to guard against malformed streams.
pub const MAX_VIDEO_PACKET_SIZE: usize = 16 * 1024 * 1024;

/// Maximum UTF-8 byte length for `TYPE_INJECT_TEXT` messages (`ControlMessageReader.INJECT_TEXT_MAX_LENGTH`).
pub const INJECT_TEXT_MAX_BYTES: usize = 300;
