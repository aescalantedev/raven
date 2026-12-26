import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FolderOpen,
  Loader2,
  Play,
  RefreshCw,
  Search,
  StopCircle,
  Trash2,
  Video,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toTauriAssetUrl } from "../../../services/ipc/tauriClient";
import { PanelCard } from "../../../core/components/PanelCard";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import type {
  MediaCaptureItem,
  RecordingStatus,
} from "../../../services/ipc/contracts";
import { MediaPreviewModal } from "./MediaPreviewModal";

interface CapturesGalleryViewProps {
  selectedSerial: string | null;
  deviceLabel?: string | null;
  isDeviceAuthorized: boolean;
}

type MediaFilter =
  | "all"
  | "screenshot"
  | "photo"
  | "screen_recording"
  | "camera_recording";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export function CapturesGalleryView({
  selectedSerial,
  deviceLabel: _deviceLabel,
  isDeviceAuthorized,
}: CapturesGalleryViewProps) {
  const [items, setItems] = useState<MediaCaptureItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & Search
  const [filter, setFilter] = useState<MediaFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Screenshot state
  const [isTakingScreenshot, setIsTakingScreenshot] = useState<boolean>(false);

  // Recording state
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>({
    isRecording: false,
    elapsedSeconds: 0,
  });
  const [isTogglingRecording, setIsTogglingRecording] =
    useState<boolean>(false);

  // Selected item for modal
  const [previewItem, setPreviewItem] = useState<MediaCaptureItem | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] =
    useState<MediaCaptureItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Banner notice
  const [bannerNotice, setBannerNotice] = useState<{
    kind: "success" | "error" | "info";
    title: string;
    details?: string | null;
  } | null>(null);

  const loadGallery = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    const res = await capturesIpcService.listCaptures();
    setIsLoading(false);
    if (res.ok) {
      setItems(res.data);
    } else {
      setErrorMsg(res.error.message);
    }
  }, []);

  const refreshRecordingStatus = useCallback(async () => {
    const res = await capturesIpcService.getRecordingStatus();
    if (res.ok) {
      setRecordingStatus(res.data);
    }
  }, []);

  useEffect(() => {
    void loadGallery();
    void refreshRecordingStatus();
  }, [loadGallery, refreshRecordingStatus]);

  // Polling recording timer if recording is active
  useEffect(() => {
    if (!recordingStatus.isRecording) return;
    const interval = setInterval(() => {
      void refreshRecordingStatus();
    }, 1000);
    return () => clearInterval(interval);
  }, [recordingStatus.isRecording, refreshRecordingStatus]);

  const handleTakeScreenshot = async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTakingScreenshot(true);
    setBannerNotice(null);
    const res = await capturesIpcService.takeScreenshot(selectedSerial);
    setIsTakingScreenshot(false);

    if (res.ok) {
      setBannerNotice({
        kind: "success",
        title: "Captura de pantalla guardada",
        details: `${res.data.fileName} (${res.data.width ?? 0} x ${res.data.height ?? 0} px)`,
      });
      setPreviewItem(res.data);
      void loadGallery();
    } else {
      setBannerNotice({
        kind: "error",
        title: "Error al tomar captura de pantalla",
        details: res.error.message,
      });
    }
  };

  const handleToggleRecording = async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTogglingRecording(true);
    setBannerNotice(null);

    if (recordingStatus.isRecording) {
      // Stop recording
      const res = await capturesIpcService.stopRecording(selectedSerial);
      setIsTogglingRecording(false);
      if (res.ok) {
        setBannerNotice({
          kind: "success",
          title: "Grabación guardada con éxito",
          details: `${res.data.fileName} (${res.data.durationSeconds ?? 0} s)`,
        });
        setRecordingStatus({ isRecording: false, elapsedSeconds: 0 });
        setPreviewItem(res.data);
        void loadGallery();
      } else {
        setBannerNotice({
          kind: "error",
          title: "Error al detener la grabación",
          details: res.error.message,
        });
        void refreshRecordingStatus();
      }
    } else {
      // Start recording
      const res = await capturesIpcService.startRecording(selectedSerial);
      setIsTogglingRecording(false);
      if (res.ok) {
        setRecordingStatus(res.data);
        setBannerNotice({
          kind: "info",
          title: "Grabación iniciada en el dispositivo",
          details: `Guardando temporalmente en Android y en espera de finalización.`,
        });
      } else {
        setBannerNotice({
          kind: "error",
          title: "No se pudo iniciar la grabación",
          details: res.error.message,
        });
      }
    }
  };

  const handleDeleteItem = async (target: MediaCaptureItem) => {
    setIsDeleting(true);
    const res = await capturesIpcService.deleteCapture(target.id);
    setIsDeleting(false);
    setDeleteConfirmTarget(null);
    if (previewItem?.id === target.id) {
      setPreviewItem(null);
    }
    if (res.ok) {
      setItems((prev) => prev.filter((it) => it.id !== target.id));
      setBannerNotice({
        kind: "info",
        title: "Elemento eliminado de la galería local",
        details: target.fileName,
      });
    } else {
      setBannerNotice({
        kind: "error",
        title: "Error al eliminar el archivo",
        details: res.error.message,
      });
    }
  };

  const handleOpenInSystem = async (id: string) => {
    const res = await capturesIpcService.openCapture(id);
    if (!res.ok) {
      setBannerNotice({
        kind: "error",
        title: "Error al abrir el archivo en el sistema",
        details: res.error.message,
      });
    }
  };

  const handleRevealInFolder = async (id: string) => {
    const res = await capturesIpcService.revealCapture(id);
    if (!res.ok) {
      setBannerNotice({
        kind: "error",
        title: "Error al ubicar el archivo en el explorador",
        details: res.error.message,
      });
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter = filter === "all" || item.kind === filter;
      const matchesQuery =
        q.length === 0 ||
        item.fileName.toLowerCase().includes(q) ||
        item.createdAt.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [items, filter, searchQuery]);

  return (
    <div className="h-full flex flex-col gap-3 min-h-0 min-w-0 p-3 bg-raven-bg">
      {/* Top Banner Notice */}
      {bannerNotice ? (
        <div
          className={`flex items-start justify-between gap-3 p-3 rounded-lg border text-xs shrink-0 animate-in fade-in ${
            bannerNotice.kind === "success"
              ? "bg-raven-success/10 border-raven-success/30 text-raven-text"
              : bannerNotice.kind === "error"
                ? "bg-raven-danger/10 border-raven-danger/30 text-raven-text"
                : "bg-raven-accent/10 border-raven-accent/30 text-raven-text"
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {bannerNotice.kind === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-raven-success shrink-0 mt-0.5" />
            ) : bannerNotice.kind === "error" ? (
              <AlertCircle className="w-4 h-4 text-raven-danger shrink-0 mt-0.5" />
            ) : (
              <Camera className="w-4 h-4 text-raven-accent shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="font-semibold">{bannerNotice.title}</p>
              {bannerNotice.details ? (
                <p className="text-[11px] text-raven-muted mt-0.5 font-mono break-all">
                  {bannerNotice.details}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            className="text-raven-muted hover:text-raven-text p-1 text-[11px] cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {/* Main Container */}
      <PanelCard
        title="Galería e historial de capturas"
        icon={<Camera className="w-4 h-4" />}
        headerRight={
          <div className="flex items-center gap-2">
            {/* Quick Action: Take Screenshot */}
            <button
              type="button"
              disabled={
                !selectedSerial || !isDeviceAuthorized || isTakingScreenshot
              }
              onClick={() => void handleTakeScreenshot()}
              className="py-1 px-2.5 rounded-lg bg-raven-accent hover:bg-raven-accent-hover text-white text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
            >
              {isTakingScreenshot ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <span>Capturar pantalla</span>
            </button>

            {/* Quick Action: Screen Recording Toggle */}
            <button
              type="button"
              disabled={
                !selectedSerial || !isDeviceAuthorized || isTogglingRecording
              }
              onClick={() => void handleToggleRecording()}
              className={`py-1 px-2.5 rounded-lg text-white text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                recordingStatus.isRecording
                  ? "bg-raven-danger hover:bg-red-600 animate-pulse"
                  : "bg-purple-600 hover:bg-purple-700"
              }`}
            >
              {isTogglingRecording ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : recordingStatus.isRecording ? (
                <StopCircle className="w-3.5 h-3.5" />
              ) : (
                <Video className="w-3.5 h-3.5" />
              )}
              <span>
                {recordingStatus.isRecording
                  ? `Detener (${formatDuration(recordingStatus.elapsedSeconds)})`
                  : "Grabar pantalla"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void loadGallery()}
              disabled={isLoading}
              title="Actualizar galería"
              className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent text-raven-muted hover:text-raven-text transition-colors cursor-pointer disabled:opacity-40"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-raven-accent" : ""}`}
              />
            </button>
          </div>
        }
        className="flex-1 min-h-0 flex flex-col"
        bodyClassName="flex flex-col min-h-0 gap-3"
      >
        {/* Controls Bar: Filters & Search */}
        <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
          {/* Tab Filter */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-raven-elevated border border-raven-border text-[11px] font-medium flex-wrap">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "all"
                  ? "bg-raven-surface text-raven-text shadow-sm"
                  : "text-raven-muted hover:text-raven-text"
              }`}
            >
              Todos ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("screenshot")}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "screenshot"
                  ? "bg-raven-surface text-raven-text shadow-sm"
                  : "text-raven-muted hover:text-raven-text"
              }`}
            >
              Capturas Pantalla (
              {items.filter((i) => i.kind === "screenshot").length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("photo")}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "photo"
                  ? "bg-raven-surface text-raven-text shadow-sm"
                  : "text-raven-muted hover:text-raven-text"
              }`}
            >
              Fotos Cámara (
              {items.filter((i) => i.kind === "photo").length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("screen_recording")}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "screen_recording"
                  ? "bg-raven-surface text-raven-text shadow-sm"
                  : "text-raven-muted hover:text-raven-text"
              }`}
            >
              Vídeo Pantalla (
              {items.filter((i) => i.kind === "screen_recording").length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("camera_recording")}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                filter === "camera_recording"
                  ? "bg-raven-surface text-raven-text shadow-sm"
                  : "text-raven-muted hover:text-raven-text"
              }`}
            >
              Vídeo Cámara (
              {items.filter((i) => i.kind === "camera_recording").length})
            </button>
          </div>

          {/* Search bar */}
          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-raven-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o fecha..."
              className="w-full bg-raven-bg border border-raven-border focus:border-raven-accent rounded-lg pl-8 pr-2.5 py-1 text-[11.5px] text-raven-text placeholder:text-raven-muted/75 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Gallery Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto raven-scroll pr-1">
          {isLoading && items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-2.5 text-raven-muted">
              <Loader2 className="w-6 h-6 text-raven-accent animate-spin" />
              <p className="text-xs">Cargando galería de capturas locales...</p>
            </div>
          ) : errorMsg ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-2.5">
              <AlertCircle className="w-6 h-6 text-raven-danger" />
              <p className="text-xs text-raven-danger font-medium">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadGallery()}
                className="px-3 py-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent text-xs text-raven-text cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-3 text-raven-muted">
              <div className="w-12 h-12 rounded-2xl bg-raven-elevated border border-raven-border flex items-center justify-center text-raven-muted">
                <Camera className="w-6 h-6 opacity-60" />
              </div>
              <p className="text-sm font-medium text-raven-text">
                No hay capturas ni grabaciones guardadas
              </p>
              <p className="text-xs max-w-sm">
                Conecta tu dispositivo Android y pulsa "Capturar pantalla" o "Grabar pantalla" para almacenar elementos multimedia en alta fidelidad.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {filteredItems.map((item) => {
                const isImage = item.kind === "screenshot" || item.kind === "photo";
                return (
                  <div
                    key={item.id}
                    onClick={() => setPreviewItem(item)}
                    className="group relative rounded-xl bg-raven-elevated/40 border border-raven-border hover:border-raven-accent/50 p-2.5 flex flex-col gap-2 transition-all cursor-pointer shadow-sm hover:shadow-md"
                  >
                    {/* Media Thumbnail Container */}
                    <div className="relative aspect-[9/16] max-h-48 w-full rounded-lg bg-black/40 border border-raven-border/50 flex items-center justify-center overflow-hidden">
                      {isImage && item.previewDataUrl ? (
                        <img
                          src={item.previewDataUrl}
                          alt={item.fileName}
                          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
                        />
                      ) : isImage ? (
                        <div className="flex flex-col items-center gap-1 text-raven-muted">
                          {item.kind === "photo" ? (
                            <Camera className="w-6 h-6 text-raven-accent/60" />
                          ) : (
                            <Eye className="w-6 h-6 text-raven-accent/60" />
                          )}
                          <span className="text-[10px]">
                            {item.kind === "photo" ? "Foto JPEG" : "Captura PNG"}
                          </span>
                        </div>
                      ) : (
                        <div className="relative w-full h-full flex items-center justify-center bg-black/60">
                          <video
                            src={toTauriAssetUrl(item.filePath)}
                            preload="metadata"
                            muted
                            playsInline
                            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200 pointer-events-none"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/10 transition-colors pointer-events-none">
                            <div className="w-8 h-8 rounded-full bg-black/60 backdrop-blur-xs border border-white/20 flex items-center justify-center text-white/90 shadow-md">
                              <Play className="w-4 h-4 ml-0.5 text-white fill-white" />
                            </div>
                          </div>
                          {item.durationSeconds ? (
                            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[9.5px] font-mono text-white/90 border border-white/10 pointer-events-none">
                              {formatDuration(item.durationSeconds)}
                            </span>
                          ) : null}
                        </div>
                      )}

                      {/* Kind Badge */}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 backdrop-blur-xs text-[9.5px] font-semibold text-white border border-white/10 uppercase">
                        {item.kind === "photo"
                          ? "FOTO"
                          : item.kind === "camera_recording"
                          ? "VÍDEO CAM"
                          : item.kind === "screenshot"
                          ? "PNG"
                          : "MP4"}
                      </span>
                    </div>

                    {/* Metadata text */}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-semibold text-raven-text truncate" title={item.fileName}>
                        {item.fileName}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-raven-muted mt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {item.createdAt.slice(11, 16)}
                        </span>
                        <span>{formatBytes(item.sizeBytes)}</span>
                      </div>
                    </div>

                    {/* Quick Card Action Buttons */}
                    <div
                      className="flex items-center justify-between gap-1 pt-1.5 border-t border-raven-border/60"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenInSystem(item.id)}
                        title="Abrir con visor predeterminado"
                        className="p-1 rounded-md bg-raven-surface hover:bg-raven-accent hover:text-white border border-raven-border text-raven-muted transition-colors cursor-pointer text-[10.5px] flex items-center gap-1 px-1.5"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Abrir</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleRevealInFolder(item.id)}
                          title="Mostrar en el explorador de Windows"
                          className="p-1 rounded-md bg-raven-surface hover:bg-raven-elevated border border-raven-border text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmTarget(item)}
                          title="Eliminar archivo local"
                          className="p-1 rounded-md bg-raven-surface hover:bg-raven-danger/20 border border-raven-border text-raven-muted hover:text-raven-danger transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PanelCard>

      {/* Full Preview Modal */}
      {previewItem ? (
        <MediaPreviewModal
          item={previewItem}
          onClose={() => setPreviewItem(null)}
          onOpenInSystem={(id) => void handleOpenInSystem(id)}
          onRevealInFolder={(id) => void handleRevealInFolder(id)}
          onDelete={(target) => setDeleteConfirmTarget(target)}
        />
      ) : null}

      {/* Delete Confirmation Modal */}
      {deleteConfirmTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="max-w-md w-full bg-raven-surface border border-raven-border rounded-xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-raven-danger/15 border border-raven-danger/30 flex items-center justify-center text-raven-danger shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold text-raven-text">
                  Confirmar eliminación de archivo
                </h4>
                <p className="text-xs text-raven-muted mt-1 leading-relaxed">
                  ¿Deseas eliminar permanentemente el archivo local{" "}
                  <span className="font-mono text-raven-text font-medium">
                    {deleteConfirmTarget.fileName}
                  </span>
                  ?
                </p>
                <p className="text-[11px] text-raven-muted/80 mt-1">
                  Nota: Esta acción solo borra el archivo en tu PC, no afecta los datos del teléfono.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-raven-border">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-raven-elevated hover:bg-raven-bg border border-raven-border text-xs text-raven-text font-medium transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleDeleteItem(deleteConfirmTarget)}
                className="px-3 py-1.5 rounded-lg bg-raven-danger hover:bg-red-600 text-xs text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Eliminar definitivamente</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
