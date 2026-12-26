use crate::scrcpy::protocol::RawVideoPacket;
use serde::{Deserialize, Serialize};

/// Envelope tag byte for JSON status/metadata messages over the Tauri IPC Channel.
pub const CHANNEL_TAG_STATUS_JSON: u8 = 0x01;

/// Envelope tag byte for binary H.264 access units over the Tauri IPC Channel.
pub const CHANNEL_TAG_VIDEO_FRAME: u8 = 0x02;

/// Structured errors for the H.264 video pipeline and bitstream parser.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DecoderError {
    EmptyPacket,
    MissingAnnexBStartCode,
    MalformedSpsHeader,
    MissingCodecConfiguration,
}

impl std::fmt::Display for DecoderError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EmptyPacket => write!(f, "Se recibió un paquete de vídeo vacío."),
            Self::MissingAnnexBStartCode => {
                write!(
                    f,
                    "El flujo H.264 no contiene códigos de inicio Annex-B válidos."
                )
            }
            Self::MalformedSpsHeader => {
                write!(
                    f,
                    "El paquete SPS de configuración H.264 está truncado o corrupto."
                )
            }
            Self::MissingCodecConfiguration => {
                write!(
                    f,
                    "Se recibió un fotograma clave sin configuración SPS/PPS previa."
                )
            }
        }
    }
}

/// Extracted H.264 SPS metadata and RFC 6381 codec string (e.g. `avc1.64001f`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct H264CodecConfig {
    pub codec_string: String,
    pub profile_idc: u8,
    pub constraint_flags: u8,
    pub level_idc: u8,
}

/// Ready-to-render video frame with Annex-B bitstream (SPS/PPS prepended on keyframes).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DecodableVideoFrame {
    pub pts_us: u64,
    pub width: u32,
    pub height: u32,
    pub is_key_frame: bool,
    pub codec_string: String,
    pub annex_b_data: Vec<u8>,
}

impl DecodableVideoFrame {
    /// Packs the video frame into a compact binary envelope (`[0x02, flags, width:u16, height:u16, pts_us:u64, payload...]`).
    pub fn into_channel_bytes(self) -> Vec<u8> {
        let mut out = Vec::with_capacity(14 + self.annex_b_data.len());
        out.push(CHANNEL_TAG_VIDEO_FRAME);
        let flags: u8 = if self.is_key_frame { 0x01 } else { 0x00 };
        out.push(flags);
        out.extend_from_slice(&(self.width.min(65535) as u16).to_be_bytes());
        out.extend_from_slice(&(self.height.min(65535) as u16).to_be_bytes());
        out.extend_from_slice(&self.pts_us.to_be_bytes());
        out.extend_from_slice(&self.annex_b_data);
        out
    }
}

/// Stateful H.264 Annex-B processor that validates NAL units, extracts SPS profile/level,
/// caches SPS/PPS configuration packets, and assembles self-contained IDR keyframes.
#[derive(Debug, Default)]
pub struct H264StreamProcessor {
    width: u32,
    height: u32,
    cached_config_bytes: Option<Vec<u8>>,
    codec_config: Option<H264CodecConfig>,
    waiting_for_keyframe: bool,
}

impl H264StreamProcessor {
    pub fn new() -> Self {
        Self {
            width: 0,
            height: 0,
            cached_config_bytes: None,
            codec_config: None,
            waiting_for_keyframe: true,
        }
    }

    pub fn update_dimensions(&mut self, width: u32, height: u32, reset: bool) {
        self.width = width;
        self.height = height;
        if reset {
            self.waiting_for_keyframe = true;
        }
    }

    pub fn dimensions(&self) -> (u32, u32) {
        (self.width, self.height)
    }

    pub fn codec_config(&self) -> Option<&H264CodecConfig> {
        self.codec_config.as_ref()
    }

    /// Processes a demuxed `RawVideoPacket` from `scrcpy-server` v5.0.1.
    /// - If `is_config` is true, validates and caches the SPS/PPS Annex-B buffer and extracts `avc1.XXXXXX`.
    /// - If `is_config` is false, validates the frame and returns `Some(DecodableVideoFrame)` once synced on a keyframe.
    pub fn process_packet(
        &mut self,
        packet: RawVideoPacket,
    ) -> Result<Option<DecodableVideoFrame>, DecoderError> {
        if packet.data.is_empty() {
            return Err(DecoderError::EmptyPacket);
        }

        let nals = parse_annex_b_nal_units(&packet.data)?;
        if nals.is_empty() {
            return Err(DecoderError::MissingAnnexBStartCode);
        }

        if packet.is_config {
            let parsed_config = extract_sps_codec_config(&nals)?;
            self.codec_config = Some(parsed_config);
            self.cached_config_bytes = Some(packet.data);
            self.waiting_for_keyframe = true;
            return Ok(None);
        }

        // Check if this packet contains an inline SPS (nal_type == 7) or IDR slice (nal_type == 5)
        let has_inline_sps = nals.iter().any(|nal| (nal[0] & 0x1F) == 7);
        let has_idr_slice = nals.iter().any(|nal| (nal[0] & 0x1F) == 5);
        let is_key_frame = packet.is_key_frame || has_idr_slice;

        if has_inline_sps {
            if let Ok(cfg) = extract_sps_codec_config(&nals) {
                self.codec_config = Some(cfg);
            }
        }

        if self.waiting_for_keyframe && !is_key_frame {
            // Drop P-frames until the first IDR keyframe arrives after connect or reset
            return Ok(None);
        }

        let codec_string = self
            .codec_config
            .as_ref()
            .map(|c| c.codec_string.clone())
            .unwrap_or_else(|| "avc1.64001f".to_string());

        let annex_b_data = if is_key_frame && !has_inline_sps {
            let Some(ref config_prefix) = self.cached_config_bytes else {
                return Err(DecoderError::MissingCodecConfiguration);
            };
            let mut combined = Vec::with_capacity(config_prefix.len() + packet.data.len());
            combined.extend_from_slice(config_prefix);
            combined.extend_from_slice(&packet.data);
            combined
        } else {
            packet.data
        };

        self.waiting_for_keyframe = false;

        Ok(Some(DecodableVideoFrame {
            pts_us: packet.pts_us,
            width: self.width,
            height: self.height,
            is_key_frame,
            codec_string,
            annex_b_data,
        }))
    }
}

/// Scans an Annex-B byte buffer for `00 00 01` or `00 00 00 01` start codes and returns slices of NAL units.
pub fn parse_annex_b_nal_units(data: &[u8]) -> Result<Vec<&[u8]>, DecoderError> {
    let mut nal_ranges: Vec<(usize, usize)> = Vec::new();
    let len = data.len();
    let mut i = 0;

    while i + 3 <= len {
        let start_code_len = if data[i] == 0 && data[i + 1] == 0 && data[i + 2] == 1 {
            3
        } else if i + 4 <= len
            && data[i] == 0
            && data[i + 1] == 0
            && data[i + 2] == 0
            && data[i + 3] == 1
        {
            4
        } else {
            0
        };

        if start_code_len > 0 {
            let nal_start = i + start_code_len;
            if let Some(last) = nal_ranges.last_mut() {
                last.1 = i;
            }
            if nal_start < len {
                nal_ranges.push((nal_start, len));
            }
            i = nal_start;
        } else {
            i += 1;
        }
    }

    let nals: Vec<&[u8]> = nal_ranges
        .into_iter()
        .filter(|(s, e)| e > s)
        .map(|(s, e)| &data[s..e])
        .collect();

    if nals.is_empty() {
        return Err(DecoderError::MissingAnnexBStartCode);
    }

    Ok(nals)
}

/// Finds the Sequence Parameter Set (`nal_unit_type == 7`) and extracts RFC 6381 `avc1.PPCCLL`.
pub fn extract_sps_codec_config(nals: &[&[u8]]) -> Result<H264CodecConfig, DecoderError> {
    let sps = nals
        .iter()
        .copied()
        .find(|nal| !nal.is_empty() && (nal[0] & 0x1F) == 7)
        .ok_or(DecoderError::MalformedSpsHeader)?;

    if sps.len() < 4 {
        return Err(DecoderError::MalformedSpsHeader);
    }

    let profile_idc = sps[1];
    let constraint_flags = sps[2];
    let level_idc = sps[3];

    if profile_idc == 0 || level_idc == 0 {
        return Err(DecoderError::MalformedSpsHeader);
    }

    let codec_string = format!("avc1.{profile_idc:02x}{constraint_flags:02x}{level_idc:02x}");

    Ok(H264CodecConfig {
        codec_string,
        profile_idc,
        constraint_flags,
        level_idc,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_sps_pps_and_prepends_config_to_keyframe() {
        let mut processor = H264StreamProcessor::new();
        processor.update_dimensions(1080, 2400, false);

        // High Profile (0x64), constraints (0x00), Level 4.0 (0x28)
        let config_bytes = vec![
            0x00, 0x00, 0x00, 0x01, 0x67, 0x64, 0x00, 0x28, 0xAC, 0xD9, // SPS (nal_type 7)
            0x00, 0x00, 0x00, 0x01, 0x68, 0xEE, 0x3C, 0x80, // PPS (nal_type 8)
        ];

        let cfg_res = processor
            .process_packet(RawVideoPacket {
                pts_us: 0,
                is_config: true,
                is_key_frame: false,
                data: config_bytes.clone(),
            })
            .unwrap();
        assert!(cfg_res.is_none());
        assert_eq!(
            processor.codec_config().unwrap().codec_string,
            "avc1.640028"
        );

        // Non-keyframe before first keyframe should be skipped cleanly
        let p_frame_res = processor
            .process_packet(RawVideoPacket {
                pts_us: 16_666,
                is_config: false,
                is_key_frame: false,
                data: vec![0x00, 0x00, 0x00, 0x01, 0x41, 0x9A],
            })
            .unwrap();
        assert!(p_frame_res.is_none());

        // IDR Keyframe (nal_type 5 = 0x65) should have SPS/PPS prepended automatically
        let idr_payload = vec![0x00, 0x00, 0x00, 0x01, 0x65, 0x88, 0x84, 0x21];
        let idr_frame = processor
            .process_packet(RawVideoPacket {
                pts_us: 33_333,
                is_config: false,
                is_key_frame: true,
                data: idr_payload.clone(),
            })
            .unwrap()
            .expect("Expected decodable IDR frame");

        assert!(idr_frame.is_key_frame);
        assert_eq!(idr_frame.width, 1080);
        assert_eq!(idr_frame.height, 2400);
        assert_eq!(idr_frame.codec_string, "avc1.640028");
        assert_eq!(
            idr_frame.annex_b_data.len(),
            config_bytes.len() + idr_payload.len()
        );
        assert!(idr_frame.annex_b_data.starts_with(&config_bytes));
    }

    #[test]
    fn rejects_corrupted_bitstream_and_malformed_sps() {
        let mut processor = H264StreamProcessor::new();

        // 1. Empty packet
        let empty_err = processor
            .process_packet(RawVideoPacket {
                pts_us: 0,
                is_config: true,
                is_key_frame: false,
                data: vec![],
            })
            .unwrap_err();
        assert_eq!(empty_err, DecoderError::EmptyPacket);

        // 2. Garbage bytes without Annex-B 00 00 01 start code
        let no_start_err = processor
            .process_packet(RawVideoPacket {
                pts_us: 0,
                is_config: true,
                is_key_frame: false,
                data: vec![0xFF, 0xAB, 0x12, 0x34],
            })
            .unwrap_err();
        assert_eq!(no_start_err, DecoderError::MissingAnnexBStartCode);

        // 3. Truncated SPS NAL unit (only 2 bytes after start code)
        let truncated_sps_err = processor
            .process_packet(RawVideoPacket {
                pts_us: 0,
                is_config: true,
                is_key_frame: false,
                data: vec![0x00, 0x00, 0x00, 0x01, 0x67, 0x64],
            })
            .unwrap_err();
        assert_eq!(truncated_sps_err, DecoderError::MalformedSpsHeader);
    }
}
