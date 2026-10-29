import type {
  IpcResult,
  MediaCaptureItem,
  RecordingStatus,
  StartRecordingOptions,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const capturesIpcService = {
  async takeScreenshot(
    serial?: string | null,
  ): Promise<IpcResult<MediaCaptureItem>> {
    return invokeIpcCommand<MediaCaptureItem>("take_device_screenshot", {
      serial: serial ?? null,
    });
  },

  async startRecording(
    serial?: string | null,
    options?: StartRecordingOptions,
  ): Promise<IpcResult<RecordingStatus>> {
    return invokeIpcCommand<RecordingStatus>("start_screen_recording", {
      serial: serial ?? null,
      options: options ?? null,
    });
  },

  async stopRecording(
    serial?: string | null,
  ): Promise<IpcResult<MediaCaptureItem>> {
    return invokeIpcCommand<MediaCaptureItem>("stop_screen_recording", {
      serial: serial ?? null,
    });
  },

  async getRecordingStatus(): Promise<IpcResult<RecordingStatus>> {
    return invokeIpcCommand<RecordingStatus>("get_screen_recording_status");
  },

  async listCaptures(): Promise<IpcResult<MediaCaptureItem[]>> {
    return invokeIpcCommand<MediaCaptureItem[]>("list_media_captures");
  },

  async deleteCapture(id: string): Promise<IpcResult<boolean>> {
    return invokeIpcCommand<boolean>("delete_media_capture", { id });
  },

  async openCapture(id: string): Promise<IpcResult<string>> {
    return invokeIpcCommand<string>("open_media_capture", { id });
  },

  async revealCapture(id: string): Promise<IpcResult<string>> {
    return invokeIpcCommand<string>("reveal_media_capture", { id });
  },
};
