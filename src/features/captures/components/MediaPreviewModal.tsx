import {
  Calendar,
  ExternalLink,
  Eye,
  FileVideo,
  FolderOpen,
  HardDrive,
  Maximize2,
  Trash2,
  X,
} from "lucide-react";
import type { MediaCaptureItem } from "../../../services/ipc/contracts";

interface MediaPreviewModalProps {
  item: MediaCaptureItem | null;
  onClose: () => void;
  onOpenInSystem: (id: string) => void;
  onRevealInFolder: (id: string) => void;
  onDelete: (item: MediaCaptureItem) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function MediaPreviewModal({
  item,
  onClose,
  onOpenInSystem,
  onRevealInFolder,
  onDelete,
}: MediaPreviewModalProps) {
  if (!item) return null;

  const isScreenshot = item.kind === "screenshot";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full max-h-[90vh] bg-raven-surface border border-raven-border rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-raven-border bg-raven-elevated/40 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isScreenshot ? (
              <Eye className="w-4 h-4 text-raven-accent shrink-0" />
            ) : (
              <FileVideo className="w-4 h-4 text-purple-400 shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-raven-text truncate">
                {item.fileName}
              </h3>
              <p className="text-[11px] text-raven-muted font-mono truncate">
                {item.filePath}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenInSystem(item.id)}
              title="Abrir en el reproductor o visor del sistema"
              className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onRevealInFolder(item.id)}
              title="Mostrar en el explorador de archivos"
              className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
            >
              <FolderOpen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              title="Eliminar archivo"
              className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-danger text-raven-muted hover:text-raven-danger transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-raven-elevated hover:bg-raven-bg border border-raven-border text-raven-muted hover:text-raven-text transition-colors cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Media Preview Body */}
        <div className="flex-1 min-h-0 p-4 bg-raven-bg/60 flex items-center justify-center overflow-auto">
          {isScreenshot && item.previewDataUrl ? (
            <img
              src={item.previewDataUrl}
              alt={item.fileName}
              className="max-h-[62vh] max-w-full rounded-lg object-contain shadow-md border border-raven-border/50"
            />
          ) : isScreenshot ? (
            <div className="text-center p-8 text-raven-muted flex flex-col items-center gap-2">
              <Eye className="w-8 h-8 opacity-40" />
              <p className="text-xs">
                Usa el visor del sistema para visualizar la imagen a resolución completa.
              </p>
            </div>
          ) : (
            <div className="text-center p-10 text-raven-muted flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
                <FileVideo className="w-8 h-8" />
              </div>
              <p className="text-sm font-medium text-raven-text">
                Grabación de pantalla MP4 ({item.durationSeconds ?? 0} s)
              </p>
              <p className="text-xs max-w-sm">
                El archivo de vídeo está codificado y almacenado localmente. Haz clic en el botón de abajo para reproducirlo.
              </p>
              <button
                type="button"
                onClick={() => onOpenInSystem(item.id)}
                className="mt-2 px-4 py-2 rounded-lg bg-raven-accent hover:bg-raven-accent-hover text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Reproducir en reproductor del sistema</span>
              </button>
            </div>
          )}
        </div>

        {/* Metadata Footer */}
        <div className="px-4 py-2.5 border-t border-raven-border bg-raven-surface flex items-center justify-between text-xs text-raven-muted flex-wrap gap-2 shrink-0">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-raven-muted" />
              <span>{item.createdAt}</span>
            </div>
            {item.width && item.height ? (
              <div className="flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-raven-muted" />
                <span className="font-mono">{item.width} x {item.height} px</span>
              </div>
            ) : null}
            <div className="flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-raven-muted" />
              <span>{formatBytes(item.sizeBytes)}</span>
            </div>
            {item.deviceModel ? (
              <span className="px-2 py-0.5 rounded bg-raven-elevated border border-raven-border text-[11px] text-raven-text">
                {item.deviceModel}
              </span>
            ) : null}
          </div>

          <div className="text-[11px]">
            {isScreenshot ? "Formato: PNG nativo sin compresión" : "Formato: Contenedor MP4 (H.264)"}
          </div>
        </div>
      </div>
    </div>
  );
}
