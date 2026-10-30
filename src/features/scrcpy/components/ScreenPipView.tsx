import {
  ArrowLeft,
  Camera,
  Home,
  Loader2,
  Menu,
  Minus,
  Pin,
  Play,
  Power,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import { deviceService } from "../../../services/ipc/deviceService";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import { useScrcpyInputControls } from "../hooks/useScrcpyInputControls";
import { useWebCodecsDecoder } from "../hooks/useWebCodecsDecoder";
import type { HardwareControlActionId } from "../models/scrcpy.model";
import { mapHardwareButtonToKeycode } from "../utils/androidKeyMap";

interface ScreenPipViewProps {
  serial?: string | null;
}

/**
 * Dedicated, always-on-top floating Picture-in-Picture window for interacting with the Android device
 * while working in other desktop applications.
 */
export function ScreenPipView({ serial: propSerial }: ScreenPipViewProps) {
  // Read serial and initial orientation from prop or URL query params
  const [serial, setSerial] = useState<string | null>(() => {
    if (propSerial) return propSerial;
    const params = new URLSearchParams(window.location.search);
    return params.get("serial") || null;
  });

  const isInitialLandscape =
    new URLSearchParams(window.location.search).get("orientation") === "landscape";

  const [isAlwaysOnTop, setIsAlwaysOnTop] = useState<boolean>(true);
  const [isTakingScreenshot, setIsTakingScreenshot] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // If no serial specified, query connected device
  useEffect(() => {
    if (!serial) {
      void deviceService.listDevices().then((res) => {
        if (res.ok && res.data.devices.length > 0) {
          const authorized =
            res.data.devices.find((d) => d.state === "device") ||
            res.data.devices[0];
          setSerial(authorized.serial);
        }
      });
    }
  }, [serial]);

  const {
    canvasRef,
    sessionState,
    videoDimensions,
    errorMessage,
    hasFirstFrame,
    startStreaming,
    stopStreaming,
  } = useWebCodecsDecoder({
    selectedSerial: serial,
    isDeviceAuthorized: true,
    initialResolution: "Nativa (100% Original)",
    initialQuality: "Calidad: Alta",
    initialOrientation: isInitialLandscape ? "landscape" : "portrait",
    autoStopOnUnmount: false,
  });

  const {
    handlePointerDown,
    handlePointerMove,
    handlePointerUpOrCancel,
    handleWheel,
    handleKeyDown,
    handleKeyUp,
    handleContextMenu,
  } = useScrcpyInputControls({ sessionState });

  const prevOrientationRef = useRef<"landscape" | "portrait">(
    isInitialLandscape ? "landscape" : "portrait",
  );

  // Dynamically adapt window size when video orientation changes (landscape vs portrait)
  useEffect(() => {
    if (hasFirstFrame && videoDimensions.width > 0 && videoDimensions.height > 0) {
      const isLandscape = videoDimensions.width > videoDimensions.height;
      const currentOrientation = isLandscape ? "landscape" : "portrait";

      if (prevOrientationRef.current !== currentOrientation) {
        prevOrientationRef.current = currentOrientation;
        try {
          const appWindow = getCurrentWebviewWindow();
          if (isLandscape) {
            void appWindow.setSize(new LogicalSize(680, 360));
          } else {
            void appWindow.setSize(new LogicalSize(360, 780));
          }
        } catch {
          // Ignored
        }
      }
    }
  }, [hasFirstFrame, videoDimensions.width, videoDimensions.height]);

  // Auto-start streaming on mount if serial is available
  useEffect(() => {
    if (serial && sessionState === "idle") {
      void startStreaming();
    }
  }, [serial, sessionState, startStreaming]);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 2500);
  };

  const handleMinimizeWindow = async () => {
    try {
      const appWindow = getCurrentWebviewWindow();
      await appWindow.minimize();
    } catch {
      // Ignored
    }
  };

  const handleCloseWindow = async () => {
    try {
      await scrcpyIpcService.closePipWindow();
    } catch {
      const appWindow = getCurrentWebviewWindow();
      await appWindow.close();
    }
  };

  const handleToggleAlwaysOnTop = async () => {
    try {
      const appWindow = getCurrentWebviewWindow();
      const next = !isAlwaysOnTop;
      await appWindow.setAlwaysOnTop(next);
      setIsAlwaysOnTop(next);
      showFeedback(next ? "Fijado arriba" : "Desfijado");
    } catch {
      // Ignored
    }
  };

  const handleHardwareKey = async (id: HardwareControlActionId) => {
    if (!serial) return;
    const keycode = mapHardwareButtonToKeycode(id);

    // Instant dispatch via active scrcpy control channel
    if (sessionState === "streaming") {
      if (id === "back") {
        void scrcpyIpcService.sendControl({ type: "back_or_screen_on" });
      } else {
        void scrcpyIpcService.sendControl({ type: "android_button", keycode });
      }
      return;
    }

    // Fallback path via ADB keyevent
    await deviceService.sendKeyevent(keycode, serial);
  };

  const handleScreenshot = async () => {
    if (!serial) return;
    setIsTakingScreenshot(true);
    try {
      const res = await capturesIpcService.takeScreenshot(serial);
      if (res.ok) {
        showFeedback("Captura guardada");
      }
    } finally {
      setIsTakingScreenshot(false);
    }
  };

  return (
    <div className="h-screen w-screen bg-[#07080F] text-raven-text flex flex-col overflow-hidden select-none font-sans">
      {/* Draggable Title Bar */}
      <div
        data-tauri-drag-region
        className="h-9 px-3 bg-[#111118] border-b border-raven-border flex items-center justify-between gap-2 shrink-0 cursor-move"
      >
        <div className="flex items-center gap-2 min-w-0" data-tauri-drag-region>
          <span className="w-2 h-2 rounded-full bg-raven-accent animate-pulse shrink-0" />
          <span className="text-[11px] font-semibold tracking-tight text-raven-text truncate">
            Raven PiP &middot; {serial || "Android"}
          </span>
          {sessionState === "streaming" && (
            <span className="text-[9.5px] font-mono text-raven-success bg-raven-success/15 px-1.5 py-0.2 rounded border border-raven-success/30">
              {videoDimensions.width}x{videoDimensions.height}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {feedbackMsg && (
            <span className="text-[10px] text-raven-accent bg-raven-accent/15 px-2 py-0.5 rounded font-medium mr-1">
              {feedbackMsg}
            </span>
          )}

          <button
            type="button"
            onClick={() => void handleToggleAlwaysOnTop()}
            title={isAlwaysOnTop ? "Desanclar de la parte superior" : "Fijar siempre visible"}
            className={`p-1 rounded hover:bg-raven-elevated transition-colors cursor-pointer ${
              isAlwaysOnTop ? "text-raven-accent" : "text-raven-muted"
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleMinimizeWindow()}
            title="Minimizar ventana flotante"
            className="p-1 rounded hover:bg-raven-elevated text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleCloseWindow()}
            title="Cerrar ventana PiP"
            className="p-1 rounded hover:bg-raven-danger/20 text-raven-muted hover:text-raven-danger transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main interactive screen viewport */}
      <div className="flex-1 relative min-h-0 min-w-0 flex items-center justify-center bg-black overflow-hidden">
        {/* WebCodecs interactive canvas */}
        <canvas
          ref={canvasRef}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
          onKeyUp={handleKeyUp}
          onContextMenu={handleContextMenu}
          className={`w-full h-full object-contain bg-black focus:outline-none touch-none cursor-pointer ${
            sessionState === "streaming" && hasFirstFrame
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
        />

        {/* Loading / Connecting Overlay */}
        {(sessionState === "starting" ||
          sessionState === "connecting" ||
          (sessionState === "streaming" && !hasFirstFrame)) && (
          <div className="absolute inset-0 bg-[#0A0A0D]/90 flex flex-col items-center justify-center p-4 text-center gap-2">
            <Loader2 className="w-6 h-6 text-raven-accent animate-spin" />
            <p className="text-xs font-medium text-raven-text">
              Conectando flujo scrcpy PiP...
            </p>
          </div>
        )}

        {/* Idle / Error State */}
        {(sessionState === "idle" || sessionState === "error") && (
          <div className="absolute inset-0 bg-[#0A0A0D] flex flex-col items-center justify-center p-4 text-center gap-3">
            <p className="text-xs text-raven-muted">
              {errorMessage || "Transmisión PiP detenida"}
            </p>
            <button
              type="button"
              onClick={() => void startStreaming()}
              disabled={!serial}
              className="px-3 py-1.5 rounded-lg bg-raven-accent hover:bg-raven-accent/90 text-raven-bg font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Reanudar pantalla</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Floating Navigation Pill */}
      <div className="px-3 py-1.5 bg-[#111118]/95 border-t border-raven-border flex items-center justify-around gap-1 shrink-0">
        <button
          type="button"
          onClick={() => void handleHardwareKey("back")}
          title="Atrás (Keycode 4)"
          className="p-1.5 rounded-lg hover:bg-raven-elevated text-raven-text/90 hover:text-raven-accent transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void handleHardwareKey("home")}
          title="Inicio (Keycode 3)"
          className="p-1.5 rounded-lg hover:bg-raven-elevated text-raven-text/90 hover:text-raven-accent transition-colors cursor-pointer"
        >
          <Home className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void handleHardwareKey("menu")}
          title="Recientes / Multitarea (Keycode 187)"
          className="p-1.5 rounded-lg hover:bg-raven-elevated text-raven-text/90 hover:text-raven-accent transition-colors cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void handleHardwareKey("power")}
          title="Encendido / Bloqueo (Keycode 26)"
          className="p-1.5 rounded-lg hover:bg-raven-elevated text-raven-text/90 hover:text-raven-warning transition-colors cursor-pointer"
        >
          <Power className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void handleScreenshot()}
          disabled={isTakingScreenshot}
          title="Captura de pantalla rápida"
          className="p-1.5 rounded-lg hover:bg-raven-elevated text-raven-text/90 hover:text-raven-accent transition-colors cursor-pointer disabled:opacity-40"
        >
          {isTakingScreenshot ? (
            <Loader2 className="w-4 h-4 animate-spin text-raven-accent" />
          ) : (
            <Camera className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (sessionState === "streaming") {
              void stopStreaming();
            } else {
              void startStreaming();
            }
          }}
          title={sessionState === "streaming" ? "Pausar flujo" : "Reanudar flujo"}
          className="p-1.5 rounded-lg hover:bg-raven-elevated text-raven-muted hover:text-raven-text transition-colors cursor-pointer ml-1"
        >
          {sessionState === "streaming" ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>
      </div>
    </div>
  );
}
