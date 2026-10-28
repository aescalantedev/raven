export type MediaCaptureKind = "screenshot" | "screen_recording";

export interface MediaCaptureItem {
  id: string;
  kind: MediaCaptureKind;
  fileName: string;
  devicePath: string;
  localSavedPath?: string;
  createdAt: string;
  resolution: string;
}
