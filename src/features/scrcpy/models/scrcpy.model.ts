export type ResolutionPreset = "1080 x 2400" | "720 x 1600" | "1440 x 3200";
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
