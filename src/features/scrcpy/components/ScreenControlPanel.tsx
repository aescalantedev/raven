import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Tv,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { listenIpcEvent } from "../../../services/ipc/tauriClient";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import type {
  DeviceRebootMode,
  LogcatDumpResult,
  SettingsTarget,
} from "../../../services/ipc/contracts";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import { deviceService } from "../../../services/ipc/deviceService";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";
import { useScrcpyInputControls } from "../hooks/useScrcpyInputControls";
import { useWebCodecsDecoder } from "../hooks/useWebCodecsDecoder";
import type {
  HardwareControlActionId,
  HardwareControlButton,
  ScreenMirrorConfig,
} from "../models/scrcpy.model";
import { mapHardwareButtonToKeycode } from "../utils/androidKeyMap";
import { HardwareControlsBar } from "./HardwareControlsBar";
import { LogcatInspectorModal } from "./LogcatInspectorModal";
import { PhoneIdleMockup } from "./PhoneIdleMockup";
import { RebootConfirmationModal } from "./RebootConfirmationModal";
import { ScreenToolbar } from "./ScreenToolbar";

interface ScreenControlPanelProps {
  initialConfig: ScreenMirrorConfig;
  hardwareButtons: HardwareControlButton[];
  selectedSerial?: string | null;
  isDeviceAuthorized?: boolean;
  expandedMode?: boolean;
  onRequestExpand?: () => void;
}

/**
 * ScreenControlPanel: Orchestrates live Android mirroring via native scrcpy-server v5.0.1.
 * Decoupled into specialized submodules for decoding, input management, toolbars, and inspection.
 */
export function ScreenControlPanel({
  initialConfig,
  hardwareButtons,
  selectedSerial = null,
  isDeviceAuthorized = false,
  expandedMode = false,
  onRequestExpand,
}: ScreenControlPanelProps) {
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);

  // Core WebCodecs video pipeline
  const {
    canvasRef,
    sessionState,
    videoDimensions,
    deviceDisplayMetrics,
    errorMessage,
    hasFirstFrame,
    resolution,
    quality,
    isLandscape,
    setResolution,
    setQuality,
    startStreaming,
    stopStreaming,
  } = useWebCodecsDecoder({
    selectedSerial,
    isDeviceAuthorized,
    initialResolution: initialConfig.resolution,
    initialQuality: initialConfig.quality,
  });

  // Interactive mouse/touch & keyboard controls
  const {
    handlePointerDown,
    handlePointerMove,
    handlePointerUpOrCancel,
    handleWheel,
    handleKeyDown,
    handleKeyUp,
    handleContextMenu,
  } = useScrcpyInputControls({ sessionState });

  // View presentation state
  const [borderlessMode, setBorderlessMode] = useState<boolean>(false);
  const [activeHardwareBtn, setActiveHardwareBtn] =
    useState<HardwareControlActionId | null>(null);
  const [isHardwareCollapsed, setIsHardwareCollapsed] = useState<boolean>(false);
  const [isTakingScreenshot, setIsTakingScreenshot] = useState<boolean>(false);
  const [screenshotSuccess, setScreenshotSuccess] = useState<boolean>(false);
  const [isPipActive, setIsPipActive] = useState<boolean>(false);
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);

  // Modals state
  const [pendingReboot, setPendingReboot] = useState<DeviceRebootMode | null>(null);
  const [isRebooting, setIsRebooting] = useState<boolean>(false);
  const [isLogcatOpen, setIsLogcatOpen] = useState<boolean>(false);
  const [logcatResult, setLogcatResult] = useState<LogcatDumpResult | null>(null);
  const [isLogcatLoading, setIsLogcatLoading] = useState<boolean>(false);
  const [logcatLines, setLogcatLines] = useState<number>(250);

  const canUseControls = Boolean(selectedSerial && isDeviceAuthorized);

  const showQuickFeedback = (msg: string) => {
    setQuickFeedback(msg);
    setTimeout(() => setQuickFeedback(null), 3000);
  };

  // Auto-connect when mounting the screen module if an authorized device is present and PiP is not running
  const hasAutoStartedRef = useRef<boolean>(false);

  useEffect(() => {
    hasAutoStartedRef.current = false;
  }, [selectedSerial]);

  useEffect(() => {
    if (
      selectedSerial &&
      isDeviceAuthorized &&
      sessionState === "idle" &&
      !isPipActive &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      void startStreaming();
    }
  }, [selectedSerial, isDeviceAuthorized, sessionState, isPipActive, startStreaming]);

  // Sync state when PiP window opens and closes to prevent freeze and resume automatically
  useEffect(() => {
    let unlistenOpened: (() => void) | undefined;
    let unlistenClosed: (() => void) | undefined;

    async function setupPipListeners() {
      unlistenOpened = await listenIpcEvent("pip-window-opened", () => {
        setIsPipActive(true);
        void stopStreaming();
      });

      unlistenClosed = await listenIpcEvent("pip-window-closed", () => {
        setIsPipActive(false);
        // Delay to allow Android and OS tunnel socket to release cleanly
        window.setTimeout(() => {
          if (selectedSerial && isDeviceAuthorized) {
            void startStreaming();
          }
        }, 200);
      });
    }

    void setupPipListeners();

    return () => {
      unlistenOpened?.();
      unlistenClosed?.();
    };
  }, [isDeviceAuthorized, selectedSerial, startStreaming, stopStreaming]);

  // Quick settings and energy actions
  const handleOpenSetting = async (target: SettingsTarget) => {
    if (!selectedSerial) return;
    const res = await toolsIpcService.openSettings(target, selectedSerial);
    if (res.ok) {
      showQuickFeedback(res.data.message);
    }
  };

  const handleToggleScreenLock = async () => {
    if (!selectedSerial) return;
    const res = await toolsIpcService.toggleScreenLock(selectedSerial);
    if (res.ok) {
      showQuickFeedback(res.data.message);
    }
  };

  const handleConfirmReboot = async () => {
    if (!pendingReboot || !selectedSerial) return;
    setIsRebooting(true);
    try {
      const res = await toolsIpcService.rebootDevice(pendingReboot, selectedSerial);
      if (res.ok) {
        showQuickFeedback(res.data.message);
      }
    } finally {
      setIsRebooting(false);
      setPendingReboot(null);
    }
  };

  const handleFetchLogcat = async () => {
    if (!selectedSerial) return;
    setIsLogcatLoading(true);
    try {
      const res = await toolsIpcService.getLogcat(logcatLines, selectedSerial);
      if (res.ok) {
        setLogcatResult(res.data);
      }
    } finally {
      setIsLogcatLoading(false);
    }
  };

  const handleHardwareButtonClick = async (id: HardwareControlActionId) => {
    if (!canUseControls) return;

    setActiveHardwareBtn(id);
    window.setTimeout(() => {
      setActiveHardwareBtn((current) => (current === id ? null : current));
    }, 220);

    const keycode = mapHardwareButtonToKeycode(id);
    const res = await deviceService.sendKeyevent(keycode, selectedSerial);
    if (!res.ok && sessionState === "streaming") {
      if (id === "back") {
        void scrcpyIpcService.sendControl({ type: "back_or_screen_on" });
      } else {
        void scrcpyIpcService.sendControl({
          type: "android_button",
          keycode,
        });
      }
    }
  };

  const handleQuickScreenshot = async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTakingScreenshot(true);
    setScreenshotSuccess(false);
    try {
      const res = await capturesIpcService.takeScreenshot(selectedSerial);
      if (res.ok) {
        setScreenshotSuccess(true);
        showQuickFeedback("Captura guardada en Galería");
        setTimeout(() => setScreenshotSuccess(false), 3000);
      }
    } finally {
      setIsTakingScreenshot(false);
    }
  };

  const handleFullscreenToggle = () => {
    const el = viewportContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen();
    }
  };

  const handleOpenPip = async () => {
    if (!selectedSerial) return;
    const res = await scrcpyIpcService.openPipWindow(selectedSerial, isLandscape);
    if (res.ok) {
      showQuickFeedback("Ventana PiP abierta");
    }
  };

  const statusBadgeNode = (() => {
    switch (sessionState) {
      case "streaming":
        return (
          <StatusBadge
            label={hasFirstFrame ? `En vivo (${videoDimensions.width}x${videoDimensions.height})` : "Sincronizando"}
            variant="success"
            size="xs"
          />
        );
      case "starting":
      case "connecting":
        return <StatusBadge label="Conectando..." variant="warning" size="xs" />;
      case "stopping":
        return <StatusBadge label="Deteniendo..." variant="neutral" size="xs" />;
      case "error":
        return <StatusBadge label="Error de sesión" variant="error" size="xs" />;
      case "idle":
      default:
        return (
          <StatusBadge
            label={isDeviceAuthorized ? "Listo" : "En espera"}
            variant={isDeviceAuthorized ? "success" : "neutral"}
            size="xs"
          />
        );
    }
  })();

  return (
    <PanelCard
      title="Control de pantalla"
      icon={<Tv className="w-4 h-4" />}
      headerRight={statusBadgeNode}
      className="h-full min-h-0"
      bodyClassName="flex flex-col justify-between min-h-0 gap-2.5"
    >
      {/* Top Stream & Quick Tools Toolbar */}
      <ScreenToolbar
        sessionState={sessionState}
        hasFirstFrame={hasFirstFrame}
        videoDimensions={videoDimensions}
        deviceDisplayMetrics={deviceDisplayMetrics}
        resolution={resolution}
        quality={quality}
        borderlessMode={borderlessMode}
        canUseControls={canUseControls}
        quickFeedback={quickFeedback}
        onStartStreaming={startStreaming}
        onStopStreaming={stopStreaming}
        onFullscreenToggle={handleFullscreenToggle}
        onRotateDevice={() => void scrcpyIpcService.sendControl({ type: "rotate_device" })}
        onExpandNotifications={() => void deviceService.executeSystemAction("expand_notifications", selectedSerial)}
        onResetVideo={() => void scrcpyIpcService.sendControl({ type: "reset_video" })}
        onOpenPipWindow={() => void handleOpenPip()}
        onOpenSetting={(target) => void handleOpenSetting(target)}
        onToggleScreenLock={() => void handleToggleScreenLock()}
        onSelectRebootMode={(mode) => setPendingReboot(mode)}
        onOpenLogcat={() => {
          setIsLogcatOpen(true);
          void handleFetchLogcat();
        }}
        onToggleBorderless={() => setBorderlessMode((prev) => !prev)}
        onChangeResolution={(res) => {
          setResolution(res);
          if (sessionState === "streaming") {
            void startStreaming(res, quality);
          }
        }}
        onChangeQuality={(qual) => {
          setQuality(qual);
          if (sessionState === "streaming") {
            void startStreaming(resolution, qual);
          }
        }}
      />

      {/* Error banner */}
      {errorMessage ? (
        <div className="px-2.5 py-1.5 rounded-lg bg-raven-danger/10 border border-raven-danger/30 flex items-center justify-between gap-2 text-[11px] text-raven-danger shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{errorMessage}</span>
          </div>
          {selectedSerial && isDeviceAuthorized ? (
            <button
              type="button"
              onClick={() => void startStreaming()}
              className="px-2 py-0.5 rounded bg-raven-danger/20 hover:bg-raven-danger/30 text-raven-text font-medium shrink-0 cursor-pointer"
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Main Viewport + Lateral Hardware Controls */}
      <div
        ref={viewportContainerRef}
        className="flex-1 min-h-0 flex items-center justify-center gap-3.5 py-1"
      >
        {/* Smartphone Chassis / Flat Canvas Viewport */}
        <div
          style={{
            aspectRatio: `${videoDimensions.width} / ${videoDimensions.height}`,
          }}
          className={`relative transition-all duration-300 ${
            borderlessMode
              ? isLandscape
                ? "w-full max-w-[1440px] h-full max-h-full rounded-xl border border-raven-border"
                : expandedMode
                  ? "h-full max-h-full rounded-xl border border-raven-border"
                  : "h-full max-h-[580px] rounded-xl border border-raven-border"
              : isLandscape
                ? "w-full max-w-[1440px] h-full max-h-full rounded-[28px] border-[3px] border-[#2C2D3A]"
                : expandedMode
                  ? "h-full max-h-full rounded-[28px] border-[3px] border-[#2C2D3A]"
                  : "h-full max-h-[560px] rounded-[28px] border-[3px] border-[#2C2D3A]"
          } bg-[#07080F] shadow-[0_14px_40px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col justify-between select-none`}
        >
          {/* Live H.264 WebCodecs Canvas */}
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
            className={`absolute inset-0 w-full h-full object-contain bg-black focus:outline-none touch-none ${
              sessionState === "streaming" && hasFirstFrame
                ? "z-20 cursor-pointer opacity-100"
                : "opacity-0 pointer-events-none"
            }`}
          />

          {/* PiP Active Overlay (when floating window is opened) */}
          {isPipActive ? (
            <div className="absolute inset-0 z-30 bg-[#0A0A0D]/95 flex flex-col items-center justify-center p-6 text-center gap-3 select-none">
              <div className="w-12 h-12 rounded-2xl bg-raven-accent/15 border border-raven-accent/30 flex items-center justify-center text-raven-accent shadow-lg">
                <ExternalLink className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-raven-text">
                  Pantalla activa en Ventana Flotante (PiP)
                </p>
                <p className="text-xs text-raven-muted max-w-xs">
                  La visualización y el control en tiempo real se encuentran en la ventana flotante siempre visible.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void scrcpyIpcService.closePipWindow()}
                className="mt-2 px-4 py-2 rounded-xl bg-raven-accent hover:bg-raven-accent/90 text-raven-bg font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
              >
                <span>Volver a esta ventana</span>
              </button>
            </div>
          ) : (
            <>
              {/* Connecting & Synchronizing Overlay */}
              {(sessionState === "starting" ||
                sessionState === "connecting" ||
                (sessionState === "streaming" && !hasFirstFrame)) && (
                <div className="absolute inset-0 z-30 bg-[#0A0A0D]/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-2.5">
                  <Loader2 className="w-7 h-7 text-raven-accent animate-spin" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-raven-text">
                      {sessionState === "starting"
                        ? "Iniciando scrcpy-server v5.0.1..."
                        : "Sincronizando flujo H.264..."}
                    </p>
                    <p className="text-[11px] text-raven-muted">
                      Estableciendo túnel de vídeo y control de baja latencia
                    </p>
                  </div>
                </div>
              )}

              {/* Static Home Screen Preview (when idle) */}
              <PhoneIdleMockup
                initialConfig={initialConfig}
                selectedSerial={selectedSerial}
                isDeviceAuthorized={isDeviceAuthorized}
                onStartStreaming={() => void startStreaming()}
              />
            </>
          )}
        </div>

        {/* Lateral Hardware Controls */}
        <HardwareControlsBar
          buttons={hardwareButtons}
          activeButton={activeHardwareBtn}
          isCollapsed={isHardwareCollapsed}
          canUseControls={canUseControls}
          isTakingScreenshot={isTakingScreenshot}
          screenshotSuccess={screenshotSuccess}
          onButtonClick={(id) => void handleHardwareButtonClick(id)}
          onScreenshotClick={() => void handleQuickScreenshot()}
          onToggleCollapse={() => setIsHardwareCollapsed((prev) => !prev)}
        />
      </div>

      {/* Bottom Indicator Bar */}
      <div className="flex items-center justify-center gap-5 pt-1 text-raven-muted shrink-0">
        <button
          type="button"
          onClick={() => void handleHardwareButtonClick("back")}
          disabled={!canUseControls}
          aria-label="Atrás"
          className="hover:text-raven-text disabled:opacity-40 transition-colors p-0.5 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              sessionState === "streaming" ? "bg-raven-success" : "bg-raven-muted"
            }`}
          />
          <span className="w-1.5 h-1.5 rounded-full bg-raven-border" />
          <span className="w-1.5 h-1.5 rounded-full bg-raven-border" />
        </div>
        <button
          type="button"
          onClick={() => onRequestExpand?.()}
          aria-label="Vista ampliada"
          className="hover:text-raven-text transition-colors p-0.5 cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Modal: Confirm Reboot */}
      {pendingReboot && (
        <RebootConfirmationModal
          mode={pendingReboot}
          isRebooting={isRebooting}
          onCancel={() => setPendingReboot(null)}
          onConfirm={() => void handleConfirmReboot()}
        />
      )}

      {/* Modal: Logcat Inspector */}
      {isLogcatOpen && (
        <LogcatInspectorModal
          selectedSerial={selectedSerial}
          logcatResult={logcatResult}
          isLoading={isLogcatLoading}
          linesLimit={logcatLines}
          onChangeLinesLimit={setLogcatLines}
          onRefresh={() => void handleFetchLogcat()}
          onClose={() => setIsLogcatOpen(false)}
        />
      )}
    </PanelCard>
  );
}
