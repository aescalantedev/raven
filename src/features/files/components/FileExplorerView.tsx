import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { StatusBadge } from "../../../core/components/StatusBadge";
import { filesIpcService } from "../../../services/ipc/filesIpc.service";
import { useFileExplorer } from "../hooks/useFileExplorer";
import { AndroidFilesPane } from "./AndroidFilesPane";
import { LocalFilesPane } from "./LocalFilesPane";

interface FileExplorerViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

export function FileExplorerView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
}: FileExplorerViewProps) {
  const explorer = useFileExplorer({ selectedSerial, isDeviceAuthorized });
  const canUseDevice = Boolean(selectedSerial && isDeviceAuthorized);

  return (
    <div className="flex flex-col gap-3 h-full w-full min-h-0 min-w-0">
      {explorer.noticeBanner ? (
        <div
          className={`px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2 text-xs shrink-0 ${
            explorer.noticeBanner.kind === "success"
              ? "bg-raven-success/10 border-raven-success/35 text-raven-success"
              : "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {explorer.noticeBanner.kind === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-semibold truncate">
              {explorer.noticeBanner.message}
            </span>
            {explorer.noticeBanner.details ? (
              <span className="text-[11px] opacity-85 truncate font-mono">
                ({explorer.noticeBanner.details})
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => explorer.setNoticeBanner(null)}
            aria-label="Cerrar aviso"
            className="p-0.5 opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      {explorer.pendingOverwriteTransfer ? (
        <div className="p-3 rounded-2xl bg-m3-tertiary-container/50 border border-m3-tertiary/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-m3-tertiary shrink-0" />
            <div className="text-xs text-m3-on-surface min-w-0">
              <div className="font-semibold text-m3-tertiary">
                Conflicto de sobrescritura detectado
              </div>
              <div className="text-[11px] truncate">
                {explorer.pendingOverwriteTransfer.conflictMessage} ¿Deseas sobrescribir el
                archivo existente?
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => explorer.setPendingOverwriteTransfer(null)}
              className="px-3 py-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-[11px] text-m3-on-surface cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                void explorer.executeTransfer(
                  explorer.pendingOverwriteTransfer!.direction,
                  explorer.pendingOverwriteTransfer!.sourcePath,
                  explorer.pendingOverwriteTransfer!.destinationDir,
                  true,
                )
              }
              className="px-3.5 py-1 rounded-full bg-m3-tertiary text-m3-surface text-[11px] font-semibold cursor-pointer"
            >
              Sobrescribir archivo
            </button>
          </div>
        </div>
      ) : null}

      {explorer.deleteTarget ? (
        <div className="p-3 rounded-2xl bg-m3-error-container/50 border border-m3-error/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trash2 className="w-4 h-4 text-m3-error shrink-0" />
            <div className="text-xs text-m3-on-error-container min-w-0">
              <div className="font-semibold">
                Confirmar eliminación en {deviceLabel ?? selectedSerial}
              </div>
              <div className="text-[11px] truncate">
                ¿Eliminar permanentemente{" "}
                <span className="font-mono font-semibold">
                  {explorer.deleteTarget.path}
                </span>
                ?
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => explorer.setDeleteTarget(null)}
              className="px-3 py-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-[11px] text-m3-on-surface cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void explorer.handleConfirmDeleteAndroidEntry()}
              className="px-3.5 py-1 rounded-full bg-m3-error text-m3-surface text-[11px] font-semibold cursor-pointer"
            >
              Confirmar eliminación
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex-1 min-h-0 grid grid-cols-12 gap-3.5">
        <LocalFilesPane
          localListing={explorer.localListing}
          isLoadingLocal={explorer.isLoadingLocal}
          localError={explorer.localError}
          selectedLocalEntry={explorer.selectedLocalEntry}
          canTransfer={canUseDevice}
          isTransferring={explorer.isTransferring}
          onSelectEntry={explorer.setSelectedLocalEntry}
          onLoadDir={(path) => void explorer.loadLocalDir(path)}
          onPickAndUpload={() => void explorer.handlePickAndUploadFromDialog()}
          onUploadSelected={explorer.handleUploadSelectedLocalFile}
        />

        <AndroidFilesPane
          deviceLabel={deviceLabel}
          canUseDevice={canUseDevice}
          androidPath={explorer.androidPath}
          androidListing={explorer.androidListing}
          isLoadingAndroid={explorer.isLoadingAndroid}
          androidError={explorer.androidError}
          selectedAndroidEntry={explorer.selectedAndroidEntry}
          inspectedMetadata={explorer.inspectedMetadata}
          isLoadingMeta={explorer.isLoadingMeta}
          showNewFolderForm={explorer.showNewFolderForm}
          newFolderName={explorer.newFolderName}
          renameTarget={explorer.renameTarget}
          renameValue={explorer.renameValue}
          canDownloadToPc={Boolean(explorer.localListing)}
          isTransferring={explorer.isTransferring}
          onLoadDir={(path) => void explorer.loadAndroidDir(path)}
          onSelectEntry={explorer.setSelectedAndroidEntry}
          onDownloadEntry={(entry) => {
            if (explorer.localListing) {
              void explorer.executeTransfer(
                "android_to_pc",
                entry.path,
                explorer.localListing.currentPath,
                false,
              );
            }
          }}
          onInspectMetadata={(entry) => void explorer.handleInspectMetadata(entry)}
          onClearMetadata={() => explorer.setInspectedMetadata(null)}
          onToggleNewFolderForm={() =>
            explorer.setShowNewFolderForm((prev) => !prev)
          }
          onChangeNewFolderName={explorer.setNewFolderName}
          onCreateFolder={() => void explorer.handleCreateFolder()}
          onCancelNewFolder={() => {
            explorer.setShowNewFolderForm(false);
            explorer.setNewFolderName("");
          }}
          onStartRename={(entry) => {
            explorer.setRenameTarget(entry);
            explorer.setRenameValue(entry.name);
          }}
          onChangeRenameValue={explorer.setRenameValue}
          onSubmitRename={() => void explorer.handleRenameAndroidEntry(false)}
          onCancelRename={() => {
            explorer.setRenameTarget(null);
            explorer.setRenameValue("");
          }}
          onRequestDelete={explorer.setDeleteTarget}
        />
      </div>

      {/* Bottom Transfer & Status Bar */}
      <div className="px-4 py-2.5 rounded-[20px] bg-m3-surface-container border border-m3-outline-variant/60 flex items-center justify-between gap-4 shrink-0">
        {explorer.transferProgress &&
        (explorer.isTransferring ||
          explorer.transferProgress.state === "running") ? (
          <div className="flex-1 flex items-center gap-3 min-w-0">
            <Loader2 className="w-4 h-4 text-m3-primary animate-spin shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-m3-on-surface truncate">
                  {explorer.transferProgress.message}
                </span>
                <span className="text-[11px] text-m3-primary font-mono">
                  {explorer.transferProgress.progressPercent}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-m3-surface-container-high overflow-hidden">
                <div
                  style={{
                    width: `${explorer.transferProgress.progressPercent}%`,
                  }}
                  className="h-full bg-m3-primary transition-all duration-300"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void filesIpcService.cancelTransfer()}
              className="px-3 py-1 rounded-full bg-m3-error-container/60 hover:bg-m3-error-container border border-m3-error/40 text-m3-on-error-container text-[11px] font-semibold cursor-pointer shrink-0"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-[11px] text-m3-on-surface-variant">
              <ArrowLeftRight className="w-3.5 h-3.5 text-m3-primary shrink-0" />
              <span>
                Envía archivos desde el PC a{" "}
                <span className="font-mono text-m3-on-surface">
                  {explorer.androidPath}
                </span>{" "}
                o pulsa <span className="text-m3-on-surface font-medium">Al PC</span>{" "}
                para descargar.
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {explorer.selectedAndroidEntry?.kind === "file" ? (
                <button
                  type="button"
                  disabled={explorer.isTransferring || !explorer.localListing}
                  onClick={explorer.handleDownloadSelectedAndroidFile}
                  className="px-3 py-1 rounded-full bg-m3-primary text-m3-on-primary text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Descargar {explorer.selectedAndroidEntry.name}</span>
                </button>
              ) : null}
              <StatusBadge
                label="Permisos estándar ADB (sin root)"
                variant="neutral"
                size="xs"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
