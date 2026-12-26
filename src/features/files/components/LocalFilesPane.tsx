import {
  ArrowRight,
  ArrowUp,
  File as FileIcon,
  Folder,
  HardDrive,
  Loader2,
  RefreshCw,
  Upload,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import type {
  LocalDirectoryListing,
  LocalFsEntry,
} from "../../../services/ipc/contracts";
import { formatBytes } from "../hooks/useFileExplorer";

interface LocalFilesPaneProps {
  localListing: LocalDirectoryListing | null;
  isLoadingLocal: boolean;
  localError: string | null;
  selectedLocalEntry: LocalFsEntry | null;
  canTransfer: boolean;
  isTransferring: boolean;
  onSelectEntry: (entry: LocalFsEntry | null) => void;
  onLoadDir: (path?: string | null) => void;
  onPickAndUpload: () => void;
  onUploadSelected: () => void;
}

export function LocalFilesPane({
  localListing,
  isLoadingLocal,
  localError,
  selectedLocalEntry,
  canTransfer,
  isTransferring,
  onSelectEntry,
  onLoadDir,
  onPickAndUpload,
  onUploadSelected,
}: LocalFilesPaneProps) {
  return (
    <div className="col-span-6 flex flex-col min-h-0 min-w-0">
      <PanelCard
        title="PC (Este equipo)"
        icon={<HardDrive className="w-4 h-4" />}
        headerRight={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPickAndUpload}
              disabled={!canTransfer || isTransferring}
              title="Elegir cualquier archivo del PC y subirlo a la carpeta actual de Android"
              className="px-2.5 py-1 rounded-full bg-m3-primary-container hover:opacity-90 border border-m3-primary/30 text-m3-on-primary-container text-[11px] font-medium flex items-center gap-1 transition-opacity cursor-pointer disabled:opacity-40"
            >
              <Upload className="w-3 h-3" />
              <span>Subir archivo...</span>
            </button>
            <button
              type="button"
              onClick={() => onLoadDir(localListing?.currentPath ?? null)}
              disabled={isLoadingLocal}
              aria-label="Actualizar carpeta local"
              title="Actualizar carpeta local"
              className="p-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingLocal ? "animate-spin text-m3-primary" : ""}`}
              />
            </button>
          </div>
        }
        className="h-full min-h-0"
        bodyClassName="flex flex-col min-h-0 gap-2.5"
      >
        {/* Quick folders bar */}
        {localListing?.quickFolders.length ? (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
            {localListing.quickFolders.map((qf) => {
              const isCurrent = localListing.currentPath === qf.path;
              return (
                <button
                  key={qf.id}
                  type="button"
                  onClick={() => onLoadDir(qf.path)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border shrink-0 transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-m3-primary-container border-m3-primary/40 text-m3-on-primary-container"
                      : "bg-m3-surface-container-high hover:bg-m3-surface-container-highest border-m3-outline-variant/50 text-m3-on-surface-variant hover:text-m3-on-surface"
                  }`}
                >
                  {qf.label}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Current PC Path + Up Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!localListing?.parentPath || isLoadingLocal}
            onClick={() =>
              localListing?.parentPath && onLoadDir(localListing.parentPath)
            }
            aria-label="Directorio superior en PC"
            title="Directorio superior en PC"
            className="p-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline text-m3-on-surface-variant hover:text-m3-on-surface disabled:opacity-40 transition-colors cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <div className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-m3-surface/80 border border-m3-outline-variant/50 text-[11px] font-mono text-m3-on-surface truncate">
            {localListing?.currentPath ?? "Cargando..."}
          </div>
        </div>

        {/* PC Entries List */}
        <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-m3-outline-variant/40 pr-1">
          {localError ? (
            <div className="p-6 text-center text-xs text-m3-error">
              {localError}
            </div>
          ) : !localListing ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 className="w-5 h-5 text-m3-primary animate-spin" />
            </div>
          ) : localListing.entries.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-m3-on-surface-variant">
              Carpeta vacía en el PC.
            </div>
          ) : (
            localListing.entries.map((entry) => {
              const isSelected = selectedLocalEntry?.path === entry.path;
              return (
                <div
                  key={entry.path}
                  onClick={() => {
                    if (entry.kind === "directory") {
                      onLoadDir(entry.path);
                    } else {
                      onSelectEntry(entry);
                    }
                  }}
                  className={`flex items-center justify-between gap-2 py-2 px-2.5 rounded-xl transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-m3-primary-container/40 border border-m3-primary/40"
                      : "hover:bg-m3-surface-container-high/50"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {entry.kind === "directory" ? (
                      <Folder className="w-4 h-4 text-m3-tertiary fill-m3-tertiary/20 shrink-0" />
                    ) : (
                      <FileIcon className="w-4 h-4 text-m3-on-surface-variant shrink-0" />
                    )}
                    <span className="text-[12px] text-m3-on-surface truncate">
                      {entry.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10.5px] text-m3-on-surface-variant tabular-nums">
                      {entry.kind === "file"
                        ? formatBytes(entry.sizeBytes)
                        : "Carpeta"}
                    </span>
                    {entry.kind === "file" && isSelected ? (
                      <button
                        type="button"
                        disabled={!canTransfer || isTransferring}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUploadSelected();
                        }}
                        className="px-2.5 py-0.5 rounded-full bg-m3-primary text-m3-on-primary text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <span>Enviar a Android</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </PanelCard>
    </div>
  );
}
