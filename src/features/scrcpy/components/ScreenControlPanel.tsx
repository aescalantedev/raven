import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Tv,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import { deviceService } from "../../../services/ipc/deviceService";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import { useScreenControl } from "../hooks/useScreenControl";
import type {
  HardwareControlButton,
  ScreenMirrorConfig,
} from "../models/scrcpy.model";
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

export function ScreenControlPanel({
  initialConfig,
  hardwareButtons,
  selectedSerial = null,
  isDeviceAuthorized = false,
  expandedMode = false,
  onRequestExpand,
}: ScreenControlPanelProps) {
  const screen = useScreenControl({
    initialConfig,
    selectedSerial,
    isDeviceAuthorized,
  });

  const { decoder, inputControls } = screen;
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
  } = decoder;

  const statusBadgeNode = (() => {
    switch (sessionState) {
      case "streaming":
        return (
          <StatusBadge
            label={
              hasFirstFrame
                ? `En vivo (${videoDimensions.width}x${videoDimensions.height})`
                : "Sincronizando"
            }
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
      <ScreenToolbar
        sessionState={sessionState}
        hasFirstFrame={hasFirstFrame}
        videoDimensions={videoDimensions}
        deviceDisplayMetrics={deviceDisplayMetrics}
        resolution={resolution}
        quality={quality}
        borderlessMode={screen.borderlessMode}
        canUseControls={screen.canUseControls}
        quickFeedback={screen.quickFeedback}
        onStartStreaming={startStreaming}
        onStopStreaming={stopStreaming}
        onFullscreenToggle={screen.handleFullscreenToggle}
        onRotateDevice={() =>
          void scrcpyIpcService.sendControl({ type: "rotate_device" })
        }
        onExpandNotifications={() =>
          void deviceService.executeSystemAction(
            "expand_notifications",
            selectedSerial,
          )
        }
        onResetVideo={() =>
          void scrcpyIpcService.sendControl({ type: "reset_video" })
        }
        onOpenPipWindow={() => void screen.handleOpenPip()}
        onOpenSetting={(target) => void screen.handleOpenSetting(target)}
        onToggleScreenLock={() => void screen.handleToggleScreenLock()}
        onSelectRebootMode={(mode) => screen.setPendingReboot(mode)}
        onOpenLogcat={() => {
          screen.setIsLogcatOpen(true);
          void screen.handleFetchLogcat();
        }}
        onToggleBorderless={() => screen.setBorderlessMode((prev) => !prev)}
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

      {errorMessage ? (
        <div className="px-3 py-1.5 rounded-2xl bg-m3-error-container/60 border border-m3-error/40 flex items-center justify-between gap-2 text-[11px] text-m3-on-error-container shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{errorMessage}</span>
          </div>
          {selectedSerial && isDeviceAuthorized ? (
            <button
              type="button"
              onClick={() => void startStreaming()}
              className="px-2.5 py-0.5 rounded-full bg-m3-error text-m3-surface font-medium shrink-0 cursor-pointer"
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        ref={screen.viewportContainerRef}
        className="flex-1 min-h-0 flex items-center justify-center gap-3.5 py-1"
      >
        <div
          style={{
            aspectRatio: `${videoDimensions.width} / ${videoDimensions.height}`,
          }}
          className={`relative transition-all duration-300 ${
            screen.borderlessMode
              ? isLandscape
                ? "w-full max-w-[1440px] h-full max-h-full rounded-xl border border-m3-outline-variant"
                : expandedMode
                  ? "h-full max-h-full rounded-xl border border-m3-outline-variant"
                  : "h-full max-h-[580px] rounded-xl border border-m3-outline-variant"
              : isLandscape
                ? "w-full max-w-[1440px] h-full max-h-full rounded-[28px] border-[3px] border-m3-outline-variant"
                : expandedMode
                  ? "h-full max-h-full rounded-[28px] border-[3px] border-m3-outline-variant"
                  : "h-full max-h-[560px] rounded-[28px] border-[3px] border-m3-outline-variant"
          } bg-black shadow-[0_14px_40px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col justify-between select-none`}
        >
          <canvas
            ref={canvasRef}
            tabIndex={0}
            onPointerDown={inputControls.handlePointerDown}
            onPointerMove={inputControls.handlePointerMove}
            onPointerUp={inputControls.handlePointerUpOrCancel}
            onPointerCancel={inputControls.handlePointerUpOrCancel}
            onWheel={inputControls.handleWheel}
            onKeyDown={inputControls.handleKeyDown}
            onKeyUp={inputControls.handleKeyUp}
            onContextMenu={inputControls.handleContextMenu}
            className={`absolute inset-0 w-full h-full object-contain bg-black focus:outline-none touch-none ${
              sessionState === "streaming" && hasFirstFrame
                ? "z-20 cursor-pointer opacity-100"
                : "opacity-0 pointer-events-none"
            }`}
          />

          {screen.isPipActive ? (
            <div className="absolute inset-0 z-30 bg-m3-surface/95 flex flex-col items-center justify-center p-6 text-center gap-3 select-none">
              <div className="w-12 h-12 rounded-2xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center shadow-lg">
                <ExternalLink className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-m3-on-surface">
                  Pantalla activa en Ventana Flotante (PiP)
                </p>
                <p className="text-xs text-m3-on-surface-variant max-w-xs">
                  La visualización y el control en tiempo real están en la ventana
                  flotante.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void scrcpyIpcService.closePipWindow()}
                className="mt-2 px-4 py-2 rounded-full bg-m3-primary text-m3-on-primary font-semibold text-xs flex items-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer shadow-md"
              >
                <span>Volver a esta ventana</span>
              </button>
            </div>
          ) : (
            <>
              {(sessionState === "starting" ||
                sessionState === "connecting" ||
                (sessionState === "streaming" && !hasFirstFrame)) && (
                <div className="absolute inset-0 z-30 bg-m3-surface/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-2.5">
                  <Loader2 className="w-7 h-7 text-m3-primary animate-spin" />
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-m3-on-surface">
                      {sessionState === "starting"
                        ? "Iniciando scrcpy-server v5.0.1..."
                        : "Sincronizando flujo H.264..."}
                    </p>
                    <p className="text-[11px] text-m3-on-surface-variant">
                      Estableciendo túnel de vídeo y control de baja latencia
                    </p>
                  </div>
                </div>
              )}

              <PhoneIdleMockup
                initialConfig={initialConfig}
                selectedSerial={selectedSerial}
                isDeviceAuthorized={isDeviceAuthorized}
                onStartStreaming={() => void startStreaming()}
              />
            </>
          )}
        </div>

        <HardwareControlsBar
          buttons={hardwareButtons}
          activeButton={screen.activeHardwareBtn}
          isCollapsed={screen.isHardwareCollapsed}
          canUseControls={screen.canUseControls}
          isTakingScreenshot={screen.isTakingScreenshot}
          screenshotSuccess={screen.screenshotSuccess}
          onButtonClick={(id) => void screen.handleHardwareButtonClick(id)}
          onScreenshotClick={() => void screen.handleQuickScreenshot()}
          onToggleCollapse={() =>
            screen.setIsHardwareCollapsed((prev) => !prev)
          }
        />
      </div>

      <div className="flex items-center justify-center gap-5 pt-1 text-m3-on-surface-variant shrink-0">
        <button
          type="button"
          onClick={() => void screen.handleHardwareButtonClick("back")}
          disabled={!screen.canUseControls}
          aria-label="Atrás"
          className="hover:text-m3-on-surface disabled:opacity-40 transition-colors p-0.5 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              sessionState === "streaming"
                ? "bg-raven-success"
                : "bg-m3-on-surface-variant"
            }`}
          />
          <span className="w-1.5 h-1.5 rounded-full bg-m3-outline-variant" />
          <span className="w-1.5 h-1.5 rounded-full bg-m3-outline-variant" />
        </div>
        <button
          type="button"
          onClick={() => onRequestExpand?.()}
          aria-label="Vista ampliada"
          className="hover:text-m3-on-surface transition-colors p-0.5 cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {screen.pendingReboot && (
        <RebootConfirmationModal
          mode={screen.pendingReboot}
          isRebooting={screen.isRebooting}
          onCancel={() => screen.setPendingReboot(null)}
          onConfirm={() => void screen.handleConfirmReboot()}
        />
      )}

      {screen.isLogcatOpen && (
        <LogcatInspectorModal
          selectedSerial={selectedSerial}
          logcatResult={screen.logcatResult}
          isLoading={screen.isLogcatLoading}
          linesLimit={screen.logcatLines}
          onChangeLinesLimit={screen.setLogcatLines}
          onRefresh={() => void screen.handleFetchLogcat()}
          onClose={() => screen.setIsLogcatOpen(false)}
        />
      )}
    </PanelCard>
  );
}
