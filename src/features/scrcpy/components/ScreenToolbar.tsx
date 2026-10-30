import {
  Battery,
  Bell,
  ChevronDown,
  Code,
  ExternalLink,
  FileText,
  Layers,
  Lock,
  Maximize2,
  Monitor,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Settings,
  Sliders,
  Square,
  Wifi,
} from "lucide-react";
import { useState } from "react";
import type {
  DeviceRebootMode,
  DisplayDiagnostics,
  ScrcpySessionState,
  SettingsTarget,
} from "../../../services/ipc/contracts";
import type {
  ResolutionPreset,
  StreamQualityPreset,
} from "../models/scrcpy.model";

const RESOLUTIONS: ResolutionPreset[] = [
  "Nativa (100% Original)",
  "1440 x 3200 (QHD+)",
  "1080 x 2400 (FHD+)",
  "720 x 1600 (HD)",
];

const QUALITIES: StreamQualityPreset[] = [
  "Calidad: Alta",
  "Calidad: Media",
  "Calidad: Baja",
];

interface ScreenToolbarProps {
  sessionState: ScrcpySessionState;
  hasFirstFrame: boolean;
  videoDimensions: { width: number; height: number };
  deviceDisplayMetrics: DisplayDiagnostics | null;
  resolution: ResolutionPreset;
  quality: StreamQualityPreset;
  borderlessMode: boolean;
  canUseControls: boolean;
  quickFeedback: string | null;
  onStartStreaming: (res?: ResolutionPreset, qual?: StreamQualityPreset) => void;
  onStopStreaming: () => void;
  onFullscreenToggle: () => void;
  onRotateDevice: () => void;
  onExpandNotifications: () => void;
  onResetVideo: () => void;
  onOpenPipWindow: () => void;
  onOpenSetting: (target: SettingsTarget) => void;
  onToggleScreenLock: () => void;
  onSelectRebootMode: (mode: DeviceRebootMode) => void;
  onOpenLogcat: () => void;
  onToggleBorderless: () => void;
  onChangeResolution: (res: ResolutionPreset) => void;
  onChangeQuality: (qual: StreamQualityPreset) => void;
}

export function ScreenToolbar({
  sessionState,
  hasFirstFrame,
  videoDimensions,
  deviceDisplayMetrics,
  resolution,
  quality,
  borderlessMode,
  canUseControls,
  quickFeedback,
  onStartStreaming,
  onStopStreaming,
  onFullscreenToggle,
  onRotateDevice,
  onExpandNotifications,
  onResetVideo,
  onOpenPipWindow,
  onOpenSetting,
  onToggleScreenLock,
  onSelectRebootMode,
  onOpenLogcat,
  onToggleBorderless,
  onChangeResolution,
  onChangeQuality,
}: ScreenToolbarProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isPowerOpen, setIsPowerOpen] = useState<boolean>(false);

  const isActiveOrConnecting =
    sessionState === "starting" ||
    sessionState === "connecting" ||
    sessionState === "streaming";

  return (
    <div className="flex items-center justify-between gap-2 pb-2 border-b border-raven-border/80 shrink-0 flex-wrap">
      {/* Left controls */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {isActiveOrConnecting ? (
          <button
            type="button"
            onClick={onStopStreaming}
            title="Detener transmisión scrcpy-server"
            className="h-7 px-2.5 rounded-md bg-raven-danger/15 hover:bg-raven-danger/25 border border-raven-danger/40 text-raven-danger flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Detener</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStartStreaming()}
            disabled={!canUseControls}
            title={
              canUseControls
                ? "Iniciar transmisión en vivo (scrcpy-server v5.0.1)"
                : "Conecta y autoriza un dispositivo para transmitir"
            }
            className="h-7 px-2.5 rounded-md bg-raven-accent hover:bg-raven-accent/90 disabled:opacity-45 disabled:pointer-events-none text-white flex items-center gap-1.5 text-[11px] font-medium transition-colors shadow-sm cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" />
            <span>Transmitir</span>
          </button>
        )}

        {/* Floating Window PiP Button */}
        <button
          type="button"
          onClick={onOpenPipWindow}
          disabled={!canUseControls}
          title="Abrir en ventana flotante independiente (Picture-in-Picture)"
          className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/60 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-accent hover:text-white transition-colors cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Ventana PiP</span>
        </button>

        <button
          type="button"
          onClick={onFullscreenToggle}
          title="Expandir vista de pantalla"
          className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onRotateDevice}
          disabled={sessionState !== "streaming"}
          title="Rotar orientación del dispositivo"
          className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onExpandNotifications}
          disabled={!canUseControls}
          title="Abrir panel de notificaciones en Android (ADB)"
          className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onResetVideo}
          disabled={sessionState !== "streaming"}
          title="Sincronizar fotograma clave de vídeo"
          className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-[1px] bg-raven-border/80 mx-1" />

        {/* Settings Menu Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen((prev) => !prev);
              setIsPowerOpen(false);
            }}
            disabled={!canUseControls}
            title="Abrir ajustes del sistema en el dispositivo"
            className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Ajustes</span>
            <ChevronDown className="w-2.5 h-2.5" />
          </button>

          {isSettingsOpen && (
            <div className="absolute left-0 top-8 z-50 w-52 rounded-xl bg-[#17171E] border border-raven-border p-1.5 shadow-2xl space-y-1 text-xs">
              <div className="px-2 py-1 text-[10px] uppercase font-semibold tracking-wider text-raven-muted border-b border-raven-border/60">
                Lanzar en dispositivo
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenSetting("developer");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Code className="w-3.5 h-3.5 text-raven-accent" />
                <span>Opciones de Desarrollador</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenSetting("general");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-raven-accent" />
                <span>Ajustes Generales</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenSetting("display");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Monitor className="w-3.5 h-3.5 text-raven-accent" />
                <span>Pantalla y Brillo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenSetting("apps");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-raven-accent" />
                <span>Lista de Aplicaciones</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenSetting("battery");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Battery className="w-3.5 h-3.5 text-raven-accent" />
                <span>Uso de Batería</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  onOpenSetting("wifi");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Wifi className="w-3.5 h-3.5 text-raven-accent" />
                <span>Ajustes de Wi-Fi</span>
              </button>
            </div>
          )}
        </div>

        {/* Power Menu Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsPowerOpen((prev) => !prev);
              setIsSettingsOpen(false);
            }}
            disabled={!canUseControls}
            title="Control de energía y reinicio"
            className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
          >
            <Power className="w-3.5 h-3.5" />
            <span>Energía</span>
            <ChevronDown className="w-2.5 h-2.5" />
          </button>

          {isPowerOpen && (
            <div className="absolute left-0 top-8 z-50 w-52 rounded-xl bg-[#17171E] border border-raven-border p-1.5 shadow-2xl space-y-1 text-xs">
              <div className="px-2 py-1 text-[10px] uppercase font-semibold tracking-wider text-raven-muted border-b border-raven-border/60">
                Energía del terminal
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPowerOpen(false);
                  onToggleScreenLock();
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-raven-accent" />
                <span>Bloquear / Desbloquear</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPowerOpen(false);
                  onSelectRebootMode("normal");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-raven-warning" />
                <span>Reiniciar Sistema</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPowerOpen(false);
                  onSelectRebootMode("recovery");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-raven-warning" />
                <span>Reinicio en Recovery</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPowerOpen(false);
                  onSelectRebootMode("bootloader");
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-raven-danger" />
                <span>Reinicio en Bootloader</span>
              </button>
            </div>
          )}
        </div>

        {/* Logcat Launcher */}
        <button
          type="button"
          onClick={onOpenLogcat}
          disabled={!canUseControls}
          title="Abrir inspector de registros Logcat"
          className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Logcat</span>
        </button>

        {/* Borderless Toggle */}
        <button
          type="button"
          onClick={onToggleBorderless}
          title={
            borderlessMode
              ? "Mostrar con marco de smartphone"
              : "Maximizar área de pantalla (sin marcos)"
          }
          className={`h-7 px-2 rounded-md border flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
            borderlessMode
              ? "bg-raven-accent/20 border-raven-accent text-raven-accent"
              : "bg-raven-elevated border-raven-border text-raven-muted hover:text-raven-text"
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>{borderlessMode ? "Sin marcos" : "Chasis"}</span>
        </button>

        {quickFeedback && (
          <span className="text-[11px] text-raven-accent bg-raven-accent/15 px-2.5 py-0.5 rounded-md border border-raven-accent/30 font-medium">
            {quickFeedback}
          </span>
        )}
      </div>

      {/* Right controls: Resolution and Quality */}
      <div className="flex items-center gap-2">
        {sessionState === "streaming" && hasFirstFrame ? (
          <span className="text-[10.5px] font-mono text-raven-success bg-raven-success/10 px-2 py-0.5 rounded border border-raven-success/20">
            {videoDimensions.width} x {videoDimensions.height} px
          </span>
        ) : deviceDisplayMetrics ? (
          <span
            title="Panel nativo del terminal detectado vía ADB"
            className="text-[10.5px] font-mono text-raven-accent bg-raven-accent/10 px-2 py-0.5 rounded border border-raven-accent/20 hidden sm:inline-block"
          >
            Panel: {deviceDisplayMetrics.physicalWidth} x {deviceDisplayMetrics.physicalHeight}
          </span>
        ) : null}

        <div className="relative">
          <select
            aria-label="Resolución de transmisión"
            value={resolution}
            onChange={(e) => onChangeResolution(e.target.value as ResolutionPreset)}
            className="appearance-none bg-raven-elevated border border-raven-border hover:border-raven-accent/40 rounded-md pl-2.5 pr-6 py-1 text-[11px] text-raven-text font-medium focus:outline-hidden focus:border-raven-accent cursor-pointer"
          >
            {RESOLUTIONS.map((item) => (
              <option
                key={item}
                value={item}
                className="bg-raven-surface text-raven-text"
              >
                {item}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3 h-3 text-raven-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
        </div>

        <div className="relative">
          <select
            aria-label="Calidad de transmisión"
            value={quality}
            onChange={(e) => onChangeQuality(e.target.value as StreamQualityPreset)}
            className="appearance-none bg-raven-elevated border border-raven-border hover:border-raven-accent/40 rounded-md pl-2.5 pr-6 py-1 text-[11px] text-raven-text font-medium focus:outline-hidden focus:border-raven-accent cursor-pointer"
          >
            {QUALITIES.map((item) => (
              <option
                key={item}
                value={item}
                className="bg-raven-surface text-raven-text"
              >
                {item}
              </option>
            ))}
          </select>
          <ChevronDown className="w-3 h-3 text-raven-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
        </div>
      </div>
    </div>
  );
}
