import { Channel } from "@tauri-apps/api/core";
import type {
  CameraDeviceInfo,
  CameraSessionConfig,
  CameraSessionSnapshot,
  IpcResult,
  MediaCaptureItem,
  RecordingStatus,
  ScrcpyVideoFramePacket,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

const CHANNEL_TAG_STATUS_JSON = 0x01;
const CHANNEL_TAG_VIDEO_FRAME = 0x02;

export interface CameraStreamCallbacks {
  onStatus: (snapshot: CameraSessionSnapshot) => void;
  onVideoFrame: (frame: ScrcpyVideoFramePacket) => void;
}

function toUint8Array(raw: unknown): Uint8Array | null {
  if (raw instanceof Uint8Array) {
    return raw;
  }
  if (raw instanceof ArrayBuffer) {
    return new Uint8Array(raw);
  }
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  if (Array.isArray(raw)) {
    return new Uint8Array(raw);
  }
  return null;
}

export const cameraIpcService = {
  async listCameras(serial?: string): Promise<IpcResult<CameraDeviceInfo[]>> {
    return invokeIpcCommand<CameraDeviceInfo[]>("list_device_cameras", {
      serial,
    });
  },

  async startSession(
    serial: string | null,
    config: CameraSessionConfig,
    callbacks: CameraStreamCallbacks,
  ): Promise<IpcResult<CameraSessionSnapshot>> {
    const onStream = new Channel<unknown>();
    const textDecoder = new TextDecoder();

    onStream.onmessage = (rawMessage: unknown) => {
      const bytes = toUint8Array(rawMessage);
      if (!bytes || bytes.byteLength < 2) {
        return;
      }

      const tag = bytes[0];
      if (tag === CHANNEL_TAG_STATUS_JSON) {
        try {
          const jsonText = textDecoder.decode(bytes.subarray(1));
          const parsed = JSON.parse(jsonText) as CameraSessionSnapshot;
          callbacks.onStatus(parsed);
        } catch {
          // Ignore malformed status frame
        }
        return;
      }

      if (tag === CHANNEL_TAG_VIDEO_FRAME && bytes.byteLength > 14) {
        const view = new DataView(
          bytes.buffer,
          bytes.byteOffset,
          bytes.byteLength,
        );
        const flags = view.getUint8(1);
        const width = view.getUint16(2, false);
        const height = view.getUint16(4, false);
        const ptsBig = view.getBigUint64(6, false);
        const ptsUs = Number(ptsBig);
        const isKeyFrame = (flags & 0x01) !== 0;
        const annexBData = bytes.subarray(14);

        callbacks.onVideoFrame({
          ptsUs,
          width,
          height,
          isKeyFrame,
          annexBData,
        });
      }
    };

    return invokeIpcCommand<CameraSessionSnapshot>("start_camera_session", {
      serial,
      config,
      channel: onStream,
    });
  },

  async stopSession(serial?: string): Promise<IpcResult<CameraSessionSnapshot>> {
    return invokeIpcCommand<CameraSessionSnapshot>("stop_camera_session", {
      serial,
    });
  },

  async getStatus(): Promise<IpcResult<CameraSessionSnapshot>> {
    return invokeIpcCommand<CameraSessionSnapshot>("get_camera_session_status");
  },

  async takePhoto(serial?: string): Promise<IpcResult<MediaCaptureItem>> {
    return invokeIpcCommand<MediaCaptureItem>("take_camera_photo", {
      serial,
    });
  },

  async startRecording(serial?: string): Promise<IpcResult<RecordingStatus>> {
    return invokeIpcCommand<RecordingStatus>("start_camera_recording", {
      serial,
    });
  },

  async stopRecording(serial?: string): Promise<IpcResult<MediaCaptureItem>> {
    return invokeIpcCommand<MediaCaptureItem>("stop_camera_recording", {
      serial,
    });
  },
};
