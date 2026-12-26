import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  StopCircle,
  Trash2,
  Video,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import {
  formatCaptureDuration,
  type MediaFilter,
  useCapturesGallery,
} from "../hooks/useCapturesGallery";
import { CaptureMediaCard } from "./CaptureMediaCard";
import { MediaPreviewModal } from "./MediaPreviewModal";

interface CapturesGalleryViewProps {
  selectedSerial: string | null;
  deviceLabel?: string | null;
  isDeviceAuthorized: boolean;
}

const FILTER_TABS: { id: MediaFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "screenshot", label: "Capturas Pantalla" },
  { id: "photo", label: "Fotos Cámara" },
  { id: "screen_recording", label: "Vídeo Pantalla" },
  { id: "camera_recording", label: "Vídeo Cámara" },
];

export function CapturesGalleryView({
  selectedSerial,
  isDeviceAuthorized,
}: CapturesGalleryViewProps) {
  const gallery = useCapturesGallery({ selectedSerial, isDeviceAuthorized });
  const canCapture = Boolean(selectedSerial && isDeviceAuthorized);

  return (
    <div className="h-full flex flex-col gap-3 min-h-0 min-w-0">
      {gallery.bannerNotice ? (
        <div
          className={`flex items-start justify-between gap-3 p-3 rounded-2xl border text-xs shrink-0 ${
            gallery.bannerNotice.kind === "success"
              ? "bg-raven-success/10 border-raven-success/30 text-m3-on-surface"
              : gallery.bannerNotice.kind === "error"
                ? "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
                : "bg-m3-primary-container/50 border-m3-primary/30 text-m3-on-surface"
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {gallery.bannerNotice.kind === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-raven-success shrink-0 mt-0.5" />
            ) : gallery.bannerNotice.kind === "error" ? (
              <AlertCircle className="w-4 h-4 text-m3-error shrink-0 mt-0.5" />
            ) : (
              <Camera className="w-4 h-4 text-m3-primary shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="font-semibold">{gallery.bannerNotice.title}</p>
              {gallery.bannerNotice.details ? (
                <p className="text-[11px] text-m3-on-surface-variant mt-0.5 font-mono break-all">
                  {gallery.bannerNotice.details}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => gallery.setBannerNotice(null)}
            className="text-m3-on-surface-variant hover:text-m3-on-surface p-1 text-[11px] cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      <PanelCard
        title="Galería e historial de capturas"
        icon={<Camera className="w-4 h-4" />}
        headerRight={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canCapture || gallery.isTakingScreenshot}
              onClick={() => void gallery.handleTakeScreenshot()}
              className="py-1.5 px-3 rounded-full bg-m3-primary text-m3-on-primary text-[11.5px] font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40"
            >
              {gallery.isTakingScreenshot ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Camera className="w-3.5 h-3.5" />
              )}
              <span>Capturar pantalla</span>
            </button>

            <button
              type="button"
              disabled={!canCapture || gallery.isTogglingRecording}
              onClick={() => void gallery.handleToggleRecording()}
              className={`py-1.5 px-3 rounded-full text-[11.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 ${
                gallery.recordingStatus.isRecording
                  ? "bg-m3-error text-m3-surface animate-pulse"
                  : "bg-m3-secondary-container text-m3-on-secondary-container hover:opacity-90"
              }`}
            >
              {gallery.isTogglingRecording ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : gallery.recordingStatus.isRecording ? (
                <StopCircle className="w-3.5 h-3.5" />
              ) : (
                <Video className="w-3.5 h-3.5" />
              )}
              <span>
                {gallery.recordingStatus.isRecording
                  ? `Detener (${formatCaptureDuration(gallery.recordingStatus.elapsedSeconds)})`
                  : "Grabar pantalla"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void gallery.loadGallery()}
              disabled={gallery.isLoading}
              aria-label="Actualizar galería"
              title="Actualizar galería"
              className="p-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer disabled:opacity-40"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${gallery.isLoading ? "animate-spin text-m3-primary" : ""}`}
              />
            </button>
          </div>
        }
        className="flex-1 min-h-0 flex flex-col"
        bodyClassName="flex flex-col min-h-0 gap-3"
      >
        <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/50 text-[11px] font-medium flex-wrap">
            {FILTER_TABS.map((tab) => {
              const count =
                tab.id === "all"
                  ? gallery.items.length
                  : gallery.items.filter((item) => item.kind === tab.id).length;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => gallery.setFilter(tab.id)}
                  className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                    gallery.filter === tab.id
                      ? "bg-m3-primary-container text-m3-on-primary-container"
                      : "text-m3-on-surface-variant hover:text-m3-on-surface"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-m3-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={gallery.searchQuery}
              onChange={(e) => gallery.setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o fecha..."
              className="w-full bg-m3-surface border border-m3-outline-variant/60 focus:border-m3-primary rounded-full pl-8 pr-3 py-1.5 text-[11.5px] text-m3-on-surface placeholder:text-m3-on-surface-variant/75 focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto raven-scroll pr-1">
          {gallery.isLoading && gallery.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-2.5 text-m3-on-surface-variant">
              <Loader2 className="w-6 h-6 text-m3-primary animate-spin" />
              <p className="text-xs">Cargando galería de capturas locales...</p>
            </div>
          ) : gallery.errorMsg ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-2.5">
              <AlertCircle className="w-6 h-6 text-m3-error" />
              <p className="text-xs text-m3-error font-medium">{gallery.errorMsg}</p>
              <button
                type="button"
                onClick={() => void gallery.loadGallery()}
                className="px-3.5 py-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-xs text-m3-on-surface cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : gallery.filteredItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8 gap-3 text-m3-on-surface-variant">
              <div className="w-12 h-12 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/60 flex items-center justify-center">
                <Camera className="w-6 h-6 opacity-60" />
              </div>
              <p className="text-sm font-medium text-m3-on-surface">
                No hay capturas ni grabaciones guardadas
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
              {gallery.filteredItems.map((item) => (
                <CaptureMediaCard
                  key={item.id}
                  item={item}
                  onPreview={gallery.setPreviewItem}
                  onOpenInSystem={(id) => void gallery.handleOpenInSystem(id)}
                  onRevealInFolder={(id) => void gallery.handleRevealInFolder(id)}
                  onRequestDelete={gallery.setDeleteConfirmTarget}
                />
              ))}
            </div>
          )}
        </div>
      </PanelCard>

      {gallery.previewItem ? (
        <MediaPreviewModal
          item={gallery.previewItem}
          onClose={() => gallery.setPreviewItem(null)}
          onOpenInSystem={(id) => void gallery.handleOpenInSystem(id)}
          onRevealInFolder={(id) => void gallery.handleRevealInFolder(id)}
          onDelete={(target) => gallery.setDeleteConfirmTarget(target)}
        />
      ) : null}

      {gallery.deleteConfirmTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
          <div className="max-w-md w-full bg-m3-surface-container border border-m3-outline-variant rounded-[24px] p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-2xl bg-m3-error-container text-m3-on-error-container flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold text-m3-on-surface">
                  Confirmar eliminación de archivo
                </h4>
                <p className="text-xs text-m3-on-surface-variant mt-1 leading-relaxed">
                  ¿Eliminar permanentemente{" "}
                  <span className="font-mono text-m3-on-surface font-medium">
                    {gallery.deleteConfirmTarget.fileName}
                  </span>
                  ? Solo borra el archivo local en tu PC.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-m3-outline-variant/50">
              <button
                type="button"
                disabled={gallery.isDeleting}
                onClick={() => gallery.setDeleteConfirmTarget(null)}
                className="px-3.5 py-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-xs text-m3-on-surface font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={gallery.isDeleting}
                onClick={() =>
                  void gallery.handleDeleteItem(gallery.deleteConfirmTarget!)
                }
                className="px-4 py-1.5 rounded-full bg-m3-error text-m3-surface text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {gallery.isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Eliminar</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
