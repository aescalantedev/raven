import {
  Camera,
  Clock,
  ExternalLink,
  Eye,
  FolderOpen,
  Play,
  Trash2,
} from "lucide-react";
import type { MediaCaptureItem } from "../../../services/ipc/contracts";
import { toTauriAssetUrl } from "../../../services/ipc/tauriClient";
import {
  formatCaptureBytes,
  formatCaptureDuration,
} from "../hooks/useCapturesGallery";

interface CaptureMediaCardProps {
  item: MediaCaptureItem;
  onPreview: (item: MediaCaptureItem) => void;
  onOpenInSystem: (id: string) => void;
  onRevealInFolder: (id: string) => void;
  onRequestDelete: (item: MediaCaptureItem) => void;
}

const KIND_BADGE_MAP: Record<MediaCaptureItem["kind"], string> = {
  photo: "FOTO",
  camera_recording: "VÍDEO CAM",
  screenshot: "PNG",
  screen_recording: "MP4",
};

export function CaptureMediaCard({
  item,
  onPreview,
  onOpenInSystem,
  onRevealInFolder,
  onRequestDelete,
}: CaptureMediaCardProps) {
  const isImage = item.kind === "screenshot" || item.kind === "photo";

  return (
    <div
      onClick={() => onPreview(item)}
      className="group relative rounded-2xl bg-m3-surface-container-high/55 border border-m3-outline-variant/60 hover:border-m3-primary/50 p-2.5 flex flex-col gap-2 transition-all cursor-pointer"
    >
      <div className="relative aspect-[9/16] max-h-48 w-full rounded-xl bg-black/40 border border-m3-outline-variant/40 flex items-center justify-center overflow-hidden">
        {isImage && item.previewDataUrl ? (
          <img
            src={item.previewDataUrl}
            alt={item.fileName}
            className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-200"
          />
        ) : isImage ? (
          <div className="flex flex-col items-center gap-1 text-m3-on-surface-variant">
            {item.kind === "photo" ? (
              <Camera className="w-6 h-6 text-m3-primary/60" />
            ) : (
              <Eye className="w-6 h-6 text-m3-primary/60" />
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
              <div className="w-8 h-8 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white/90 shadow-md">
                <Play className="w-4 h-4 ml-0.5 text-white fill-white" />
              </div>
            </div>
            {item.durationSeconds ? (
              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[9.5px] font-mono text-white/90 border border-white/10 pointer-events-none">
                {formatCaptureDuration(item.durationSeconds)}
              </span>
            ) : null}
          </div>
        )}

        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9.5px] font-semibold text-white border border-white/10 uppercase">
          {KIND_BADGE_MAP[item.kind]}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p
          className="text-[11.5px] font-semibold text-m3-on-surface truncate"
          title={item.fileName}
        >
          {item.fileName}
        </p>
        <div className="flex items-center justify-between text-[10px] text-m3-on-surface-variant mt-1">
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {item.createdAt.slice(11, 16)}
          </span>
          <span>{formatCaptureBytes(item.sizeBytes)}</span>
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-1 pt-1.5 border-t border-m3-outline-variant/50"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => onOpenInSystem(item.id)}
          title="Abrir con visor predeterminado"
          className="py-1 px-2 rounded-full bg-m3-surface-container hover:bg-m3-primary hover:text-m3-on-primary border border-m3-outline-variant/60 text-m3-on-surface-variant transition-colors cursor-pointer text-[10.5px] flex items-center gap-1"
        >
          <ExternalLink className="w-3 h-3" />
          <span>Abrir</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onRevealInFolder(item.id)}
            aria-label="Mostrar en el explorador"
            title="Mostrar en el explorador"
            className="p-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(item)}
            aria-label="Eliminar archivo local"
            title="Eliminar archivo local"
            className="p-1.5 rounded-full bg-m3-surface-container hover:bg-m3-error-container/60 border border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-error transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
