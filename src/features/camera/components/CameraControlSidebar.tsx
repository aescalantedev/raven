import {
  Camera,
  Play,
  RefreshCw,
  Sliders,
  Square,
  Video,
} from "lucide-react";
import type {
  CameraDeviceInfo,
  MediaCaptureItem,
} from "../../../services/ipc/contracts";

interface CameraControlSidebarProps {
  cameras: CameraDeviceInfo[];
  selectedCameraId: string;
  selectedResolution: number;
  selectedFps: number;
  isLoadingCameras: boolean;
  isStreaming: boolean;
  isStarting: boolean;
  canStartStream: boolean;
  selectedSerial: string | null;
  lastSavedMedia: MediaCaptureItem | null;
  onSelectCamera: (id: string) => void;
  onSelectResolution: (res: number) => void;
  onSelectFps: (fps: number) => void;
  onRefreshCameras: () => void;
  onStartStream: () => void;
  onStopStream: () => void;
}

export function CameraControlSidebar({
  cameras,
  selectedCameraId,
  selectedResolution,
  selectedFps,
  isLoadingCameras,
  isStreaming,
  isStarting,
  canStartStream,
  selectedSerial,
  lastSavedMedia,
  onSelectCamera,
  onSelectResolution,
  onSelectFps,
  onRefreshCameras,
  onStartStream,
  onStopStream,
}: CameraControlSidebarProps) {
  return (
    <div className="space-y-4 overflow-y-auto raven-scroll pr-0.5">
      {/* Camera Selection Card */}
      <div className="bg-m3-surface-container border border-m3-outline-variant/60 rounded-[24px] p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-m3-primary" />
            <h3 className="text-xs font-semibold text-m3-on-surface">
              Selección de Sensor
            </h3>
          </div>
          <button
            type="button"
            onClick={onRefreshCameras}
            disabled={isLoadingCameras || !selectedSerial}
            aria-label="Volver a consultar cámaras"
            title="Volver a consultar cámaras"
            className="text-xs text-m3-on-surface-variant hover:text-m3-primary transition-colors disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoadingCameras ? "animate-spin" : ""}`}
            />
          </button>
        </div>

        {cameras.length > 0 ? (
          <div className="space-y-2">
            {cameras.map((cam) => {
              const isSelected = selectedCameraId === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCamera(cam.id)}
                  disabled={isStreaming}
                  className={`w-full text-left p-2.5 rounded-2xl border text-xs transition-all cursor-pointer disabled:opacity-50 ${
                    isSelected
                      ? "bg-m3-primary-container/60 border-m3-primary text-m3-on-surface"
                      : "bg-m3-surface-container-high/70 border-m3-outline-variant/50 text-m3-on-surface-variant hover:border-m3-outline"
                  }`}
                >
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="font-medium text-m3-on-surface">
                      {cam.facing === "front"
                        ? "Frontal (Selfie)"
                        : "Trasera (Principal)"}
                    </span>
                    <span className="font-mono text-[10px] text-m3-primary">
                      ID {cam.id}
                    </span>
                  </div>
                  <div className="text-[11px] text-m3-on-surface-variant">
                    {cam.maxResolution} · {cam.fpsList.join("/")} FPS
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-4 text-xs text-m3-on-surface-variant">
            {isLoadingCameras
              ? "Consultando sensores en el dispositivo..."
              : "No se encontraron sensores o el dispositivo está desconectado."}
          </div>
        )}
      </div>

      {/* Stream Settings Card */}
      <div className="bg-m3-surface-container border border-m3-outline-variant/60 rounded-[24px] p-4">
        <h3 className="text-xs font-semibold text-m3-on-surface mb-3">
          Parámetros de Vídeo
        </h3>

        <div className="space-y-3 text-xs">
          <div>
            <label className="text-m3-on-surface-variant block mb-1">
              Resolución
            </label>
            <select
              value={selectedResolution}
              onChange={(e) => onSelectResolution(Number(e.target.value))}
              disabled={isStreaming}
              className="w-full bg-m3-surface-container-high border border-m3-outline-variant rounded-2xl px-3 py-2 text-m3-on-surface outline-none focus:border-m3-primary transition-colors disabled:opacity-50"
            >
              <option value={1920}>Full HD (1920 x 1080)</option>
              <option value={1280}>HD (1280 x 720)</option>
              <option value={2560}>2K QHD (2560 x 1440)</option>
              <option value={3840}>4K Ultra HD (3840 x 2160)</option>
            </select>
          </div>

          <div>
            <label className="text-m3-on-surface-variant block mb-1">
              Tasa de Cuadros
            </label>
            <select
              value={selectedFps}
              onChange={(e) => onSelectFps(Number(e.target.value))}
              disabled={isStreaming}
              className="w-full bg-m3-surface-container-high border border-m3-outline-variant rounded-2xl px-3 py-2 text-m3-on-surface outline-none focus:border-m3-primary transition-colors disabled:opacity-50"
            >
              <option value={30}>30 FPS (Recomendado)</option>
              <option value={60}>60 FPS (Alta fluidez)</option>
              <option value={24}>24 FPS (Cinemático)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Master Stream Action Button */}
      <div className="bg-m3-surface-container border border-m3-outline-variant/60 rounded-[24px] p-4">
        {isStreaming ? (
          <button
            type="button"
            onClick={onStopStream}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-m3-error text-m3-surface text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Square className="w-4 h-4 fill-current" />
            <span>Detener Transmisión</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartStream}
            disabled={isStarting || !canStartStream}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-full bg-m3-primary text-m3-on-primary text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Iniciar Transmisión</span>
          </button>
        )}
      </div>

      {/* Last Captured Media Preview */}
      {lastSavedMedia && (
        <div className="bg-m3-surface-container border border-m3-outline-variant/60 rounded-[24px] p-4">
          <span className="text-[11px] font-medium text-m3-on-surface-variant block mb-2">
            Última captura generada:
          </span>
          <div className="flex items-center gap-2 text-xs text-m3-on-surface">
            {lastSavedMedia.kind === "photo" ? (
              <Camera className="w-4 h-4 text-m3-primary shrink-0" />
            ) : (
              <Video className="w-4 h-4 text-m3-error shrink-0" />
            )}
            <span className="font-mono truncate">{lastSavedMedia.fileName}</span>
          </div>
          <div className="text-[10px] text-m3-on-surface-variant mt-1">
            {(lastSavedMedia.sizeBytes / 1024).toFixed(1)} KB ·{" "}
            {lastSavedMedia.createdAt}
          </div>
        </div>
      )}
    </div>
  );
}
