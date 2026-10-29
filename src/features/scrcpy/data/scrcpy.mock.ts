import type { HardwareControlButton, ScreenMirrorConfig } from "../models/scrcpy.model";

export const MOCK_SCREEN_MIRROR_CONFIG: ScreenMirrorConfig = {
  resolution: "Nativa (100% Original)",
  quality: "Calidad: Alta",
  isLive: true,
  clockTime: "10:42",
  dateLabel: "Mar, 22 Abr",
  weatherLabel: "Despejado 18°C",
};

export const HARDWARE_CONTROL_BUTTONS: HardwareControlButton[] = [
  { id: "volume-up", label: "Volumen +" },
  { id: "volume-down", label: "Volumen -" },
  { id: "power", label: "Encendido" },
  { id: "home", label: "Inicio" },
  { id: "back", label: "Atrás" },
  { id: "menu", label: "Menú" },
];
