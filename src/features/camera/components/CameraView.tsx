import {
  AlertCircle,
  Camera,
  CheckCircle2,
  CircleDot,
  Eye,
  FlipHorizontal,
  Images,
  RefreshCw,
  RotateCw,
  Sparkles,
  Video,
} from "lucide-react";
import {
  formatCameraTimer,
  useCameraSession,
} from "../hooks/useCameraSession";
import { CameraControlSidebar } from "./CameraControlSidebar";

interface CameraViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
  onOpenGallery?: () => void;
}

export function CameraView({
  selectedSerial,
  isDeviceAuthorized,
  onOpenGallery,
}: CameraViewProps) {
  const camera = useCameraSession({ selectedSerial, isDeviceAuthorized });
  const canStartStream = Boolean(selectedSerial && isDeviceAuthorized);

  return (
    <div className="h-full w-full flex flex-col min-h-0 min-w-0 gap-3">
      {/* Feedback alert */}
      {camera.feedback && (
        <div
          className={`px-4 py-2 rounded-2xl border flex items-center gap-2 text-xs shrink-0 ${
            camera.feedback.type === "success"
              ? "bg-raven-success/10 border-raven-success/30 text-raven-success"
              : "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
          }`}
        >
          {camera.feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{camera.feedback.message}</span>
        </div>
      )}

      {/* Main Workspace Layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-4 gap-4">
        {/* Viewport: Live Camera Feed (3 cols) */}
        <div className="lg:col-span-3 flex flex-col bg-m3-surface-container rounded-[24px] border border-m3-outline-variant/60 overflow-hidden relative">
          {/* Top Viewport Overlay Badges */}
          <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2">
              {camera.isStreaming ? (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-surface-container/90 backdrop-blur-md border border-m3-outline-variant/60 text-[11px] text-raven-success font-medium">
                  <span className="w-2 h-2 rounded-full bg-raven-success animate-pulse" />
                  <span>En vivo</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-surface-container/90 backdrop-blur-md border border-m3-outline-variant/60 text-[11px] text-m3-on-surface-variant">
                  <Eye className="w-3 h-3" />
                  <span>Detenido</span>
                </div>
              )}

              {camera.isStreaming && (
                <div className="px-3 py-1 rounded-full bg-m3-surface-container/90 backdrop-blur-md border border-m3-outline-variant/60 text-[11px] text-m3-on-surface font-mono">
                  {camera.dimensions.width}x{camera.dimensions.height} ·{" "}
                  {camera.selectedFps} FPS
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pointer-events-auto">
              {camera.isRecording && (
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-error-container/90 border border-m3-error/40 text-xs text-m3-on-error-container font-mono font-medium animate-pulse">
                  <CircleDot className="w-3.5 h-3.5" />
                  <span>REC {formatCameraTimer(camera.recordingSeconds)}</span>
                </div>
              )}

              {onOpenGallery && (
                <button
                  type="button"
                  onClick={onOpenGallery}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-surface-container-high/90 hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-[11px] text-m3-on-surface transition-colors cursor-pointer"
                >
                  <Images className="w-3.5 h-3.5 text-m3-primary" />
                  <span>Galería</span>
                </button>
              )}
            </div>
          </div>

          {/* Canvas or Idle Container */}
          <div className="flex-1 min-h-0 flex items-center justify-center relative p-2 overflow-hidden bg-black/40">
            {camera.isStreaming ? (
              <canvas
                ref={camera.canvasRef}
                style={{
                  transform: `rotate(${camera.rotation}deg) ${camera.isMirrored ? "scaleX(-1)" : ""}`,
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  transition: "transform 0.2s ease-out",
                }}
                className={`rounded-xl shadow-2xl transition-opacity duration-300 ${
                  camera.hasFirstFrame ? "opacity-100" : "opacity-0"
                }`}
              />
            ) : null}

            {(!camera.isStreaming || !camera.hasFirstFrame) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center z-10">
                {camera.isStarting ? (
                  <>
                    <RefreshCw className="w-10 h-10 text-m3-primary animate-spin mb-3" />
                    <h3 className="text-sm font-medium text-m3-on-surface">
                      Iniciando sensor óptico...
                    </h3>
                    <p className="text-xs text-m3-on-surface-variant mt-1">
                      Estableciendo conexión por socket con scrcpy-server.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="p-4 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/60 mb-3 text-m3-primary">
                      <Video className="w-10 h-10" />
                    </div>
                    <h3 className="text-sm font-semibold text-m3-on-surface">
                      Cámara Android en Espera
                    </h3>
                    <p className="text-xs text-m3-on-surface-variant max-w-sm mt-1 mb-4">
                      Selecciona una cámara en el panel lateral y pulsa &quot;Iniciar
                      Transmisión&quot; para visualizar el flujo de vídeo.
                    </p>
                    {camera.cameras.length > 0 && (
                      <div className="text-[11px] text-m3-on-surface-variant bg-m3-surface-container-high border border-m3-outline-variant/60 rounded-full px-3.5 py-1.5 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-m3-primary" />
                        <span>
                          {camera.cameras.length} sensores ópticos detectados.
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {camera.errorMessage && (
              <div className="absolute bottom-4 left-4 right-4 z-30 bg-m3-error-container/80 border border-m3-error/40 rounded-2xl p-3 flex items-start gap-2.5 text-xs text-m3-on-error-container backdrop-blur-md">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-semibold block">
                    Aviso del sistema de cámara:
                  </span>
                  <span>{camera.errorMessage}</span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Viewport Bar */}
          <div className="p-3 bg-m3-surface-container-low border-t border-m3-outline-variant/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => camera.setRotation((r) => (r + 90) % 360)}
                aria-label="Rotar vista previa 90 grados"
                title="Rotar vista previa 90°"
                className="p-2 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest text-m3-on-surface transition-colors cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => camera.setIsMirrored((m) => !m)}
                aria-label="Volteo horizontal"
                title="Volteo horizontal (espejo)"
                className={`p-2 rounded-full border transition-colors cursor-pointer ${
                  camera.isMirrored
                    ? "bg-m3-primary-container border-m3-primary/40 text-m3-on-primary-container"
                    : "bg-m3-surface-container-high border-m3-outline-variant/60 text-m3-on-surface hover:bg-m3-surface-container-highest"
                }`}
              >
                <FlipHorizontal className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void camera.handleTakePhoto()}
                disabled={!camera.isStreaming || camera.isTakingPhoto}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-m3-on-surface text-xs font-medium transition-colors cursor-pointer disabled:opacity-40"
              >
                <Camera className="w-3.5 h-3.5 text-m3-primary" />
                <span>{camera.isTakingPhoto ? "Capturando..." : "Foto"}</span>
              </button>

              <button
                type="button"
                onClick={() => void camera.handleToggleRecording()}
                disabled={!camera.isStreaming}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                  camera.isRecording
                    ? "bg-m3-error text-m3-surface"
                    : "bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-m3-on-surface"
                }`}
              >
                <CircleDot
                  className={`w-3.5 h-3.5 ${camera.isRecording ? "animate-pulse" : "text-m3-error"}`}
                />
                <span>{camera.isRecording ? "Detener REC" : "Grabar"}</span>
              </button>
            </div>
          </div>
        </div>

        <CameraControlSidebar
          cameras={camera.cameras}
          selectedCameraId={camera.selectedCameraId}
          selectedResolution={camera.selectedResolution}
          selectedFps={camera.selectedFps}
          isLoadingCameras={camera.isLoadingCameras}
          isStreaming={camera.isStreaming}
          isStarting={camera.isStarting}
          canStartStream={canStartStream}
          selectedSerial={selectedSerial}
          lastSavedMedia={camera.lastSavedMedia}
          onSelectCamera={camera.setSelectedCameraId}
          onSelectResolution={camera.setSelectedResolution}
          onSelectFps={camera.setSelectedFps}
          onRefreshCameras={() => void camera.refreshCameraList()}
          onStartStream={() => void camera.handleStartStream()}
          onStopStream={() => void camera.handleStopStream()}
        />
      </div>
    </div>
  );
}
