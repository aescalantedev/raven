export type ResolutionPreset =
  | "Nativa (100% Original)"
  | "1440 x 3200 (QHD+)"
  | "1080 x 2400 (FHD+)"
  | "720 x 1600 (HD)";
export type StreamQualityPreset = "Calidad: Alta" | "Calidad: Media" | "Calidad: Baja";

export interface ScreenMirrorConfig {
  resolution: ResolutionPreset;
  quality: StreamQualityPreset;
  isLive: boolean;
  clockTime: string;
  dateLabel: string;
  weatherLabel: string;
}

export type HardwareControlActionId =
  | "volume-up"
  | "volume-down"
  | "power"
  | "home"
  | "back"
  | "menu";

export interface HardwareControlButton {
  id: HardwareControlActionId;
  label: string;
}
