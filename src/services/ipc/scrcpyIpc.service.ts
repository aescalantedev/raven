import { Channel } from "@tauri-apps/api/core";
import type {
  IpcResult,
  ScrcpySessionConfig,
  ScrcpySessionSnapshot,
  ScrcpyVideoFramePacket,
  ViewerInputPayload,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

const CHANNEL_TAG_STATUS_JSON = 0x01;
const CHANNEL_TAG_VIDEO_FRAME = 0x02;

export interface ScrcpyStreamCallbacks {
  onStatus: (snapshot: ScrcpySessionSnapshot) => void;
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

/**
 * Infrastructure IPC service for Raven's native `scrcpy-server` v5.0.1 client.
 */
export const scrcpyIpcService = {
  async startSession(
    serial: string | null,
    config: ScrcpySessionConfig,
    callbacks: ScrcpyStreamCallbacks,
  ): Promise<IpcResult<ScrcpySessionSnapshot>> {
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
          const parsed = JSON.parse(jsonText) as ScrcpySessionSnapshot;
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

    return invokeIpcCommand<ScrcpySessionSnapshot>("start_scrcpy_session", {
      serial,
      config,
      onStream,
    });
  },

  async stopSession(): Promise<IpcResult<ScrcpySessionSnapshot>> {
    return invokeIpcCommand<ScrcpySessionSnapshot>("stop_scrcpy_session");
  },

  async getSessionStatus(): Promise<IpcResult<ScrcpySessionSnapshot>> {
    return invokeIpcCommand<ScrcpySessionSnapshot>("get_scrcpy_session_status");
  },

  async sendControl(input: ViewerInputPayload): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("send_scrcpy_control", { input });
  },

  async openPipWindow(
    serial?: string | null,
    isLandscape?: boolean,
  ): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("open_pip_window", {
      serial: serial ?? null,
      isLandscape: isLandscape ?? null,
    });
  },

  async closePipWindow(): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("close_pip_window");
  },
};
