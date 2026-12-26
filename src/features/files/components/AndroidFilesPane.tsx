import {
  ArrowUp,
  Download,
  Edit3,
  File as FileIcon,
  Folder,
  FolderPlus,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import type {
  AndroidDirectoryListing,
  AndroidFsEntry,
  AndroidPathMetadata,
} from "../../../services/ipc/contracts";
import { formatBytes } from "../hooks/useFileExplorer";

const ANDROID_QUICK_PATHS = [
  { label: "Interno (/sdcard)", path: "/sdcard" },
  { label: "Download", path: "/sdcard/Download" },
  { label: "DCIM", path: "/sdcard/DCIM" },
  { label: "Pictures", path: "/sdcard/Pictures" },
  { label: "Movies", path: "/sdcard/Movies" },
  { label: "Documents", path: "/sdcard/Documents" },
  { label: "Raíz (/)", path: "/" },
];

interface AndroidFilesPaneProps {
  deviceLabel: string | null;
  canUseDevice: boolean;
  androidPath: string;
  androidListing: AndroidDirectoryListing | null;
  isLoadingAndroid: boolean;
  androidError: { code: string; message: string; details?: string | null } | null;
  selectedAndroidEntry: AndroidFsEntry | null;
  inspectedMetadata: AndroidPathMetadata | null;
  isLoadingMeta: boolean;
  showNewFolderForm: boolean;
  newFolderName: string;
  renameTarget: AndroidFsEntry | null;
  renameValue: string;
  canDownloadToPc: boolean;
  isTransferring: boolean;
  onLoadDir: (path: string) => void;
  onSelectEntry: (entry: AndroidFsEntry | null) => void;
  onDownloadEntry: (entry: AndroidFsEntry) => void;
  onInspectMetadata: (entry: AndroidFsEntry) => void;
  onClearMetadata: () => void;
  onToggleNewFolderForm: () => void;
  onChangeNewFolderName: (value: string) => void;
  onCreateFolder: () => void;
  onCancelNewFolder: () => void;
  onStartRename: (entry: AndroidFsEntry) => void;
  onChangeRenameValue: (value: string) => void;
  onSubmitRename: () => void;
  onCancelRename: () => void;
  onRequestDelete: (entry: AndroidFsEntry) => void;
}

export function AndroidFilesPane({
  deviceLabel,
  canUseDevice,
  androidPath,
  androidListing,
  isLoadingAndroid,
  androidError,
  selectedAndroidEntry,
  inspectedMetadata,
  isLoadingMeta,
  showNewFolderForm,
  newFolderName,
  renameTarget,
  renameValue,
  canDownloadToPc,
  isTransferring,
  onLoadDir,
  onSelectEntry,
  onDownloadEntry,
  onInspectMetadata,
  onClearMetadata,
  onToggleNewFolderForm,
  onChangeNewFolderName,
  onCreateFolder,
  onCancelNewFolder,
  onStartRename,
  onChangeRenameValue,
  onSubmitRename,
  onCancelRename,
  onRequestDelete,
}: AndroidFilesPaneProps) {
  return (
    <div className="col-span-6 flex flex-col min-h-0 min-w-0">
      <PanelCard
        title={deviceLabel ? `Android · ${deviceLabel}` : "Almacenamiento Android"}
        icon={<Smartphone className="w-4 h-4" />}
        headerRight={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canUseDevice}
              onClick={onToggleNewFolderForm}
              title="Crear nueva carpeta en el directorio actual de Android"
              className="px-2.5 py-1 rounded-full bg-m3-surface-container-high hover:border-m3-outline border border-m3-outline-variant/60 text-[11px] font-medium text-m3-on-surface flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
            >
              <FolderPlus className="w-3.5 h-3.5 text-m3-tertiary" />
              <span>Nueva carpeta</span>
            </button>
            <button
              type="button"
              disabled={!canUseDevice || isLoadingAndroid}
              onClick={() => onLoadDir(androidPath)}
              aria-label="Actualizar directorio de Android"
              title="Actualizar directorio de Android"
              className="p-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer disabled:opacity-40"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingAndroid ? "animate-spin text-m3-primary" : ""}`}
              />
            </button>
          </div>
        }
        className="h-full min-h-0"
        bodyClassName="flex flex-col min-h-0 gap-2.5"
      >
        {/* Quick Android storage locations */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0">
          {ANDROID_QUICK_PATHS.map((qp) => {
            const active = androidPath === qp.path;
            return (
              <button
                key={qp.path}
                type="button"
                disabled={!canUseDevice}
                onClick={() => onLoadDir(qp.path)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
                  active
                    ? "bg-m3-primary-container border-m3-primary/40 text-m3-on-primary-container"
                    : "bg-m3-surface-container-high hover:bg-m3-surface-container-highest border-m3-outline-variant/50 text-m3-on-surface-variant hover:text-m3-on-surface"
                }`}
              >
                {qp.label}
              </button>
            );
          })}
        </div>

        {/* Current Android Path + Parent navigation */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!canUseDevice || !androidListing?.parentPath || isLoadingAndroid}
            onClick={() =>
              androidListing?.parentPath && onLoadDir(androidListing.parentPath)
            }
            aria-label="Subir al directorio superior en Android"
            title="Subir al directorio superior en Android"
            className="p-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline text-m3-on-surface-variant hover:text-m3-on-surface disabled:opacity-40 transition-colors cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <div className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-m3-surface/80 border border-m3-outline-variant/50 text-[11px] font-mono text-m3-on-surface truncate">
            {androidListing?.currentPath ?? androidPath}
          </div>
        </div>

        {/* Inline New Folder Form */}
        {showNewFolderForm ? (
          <div className="p-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-primary/40 flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => onChangeNewFolderName(e.target.value)}
              placeholder="Nombre de la nueva carpeta..."
              className="flex-1 bg-m3-surface border border-m3-outline-variant rounded-full px-3 py-1 text-xs text-m3-on-surface focus:outline-none focus:border-m3-primary"
            />
            <button
              type="button"
              onClick={onCreateFolder}
              className="px-3.5 py-1 rounded-full bg-m3-primary text-m3-on-primary text-xs font-semibold cursor-pointer"
            >
              Crear
            </button>
            <button
              type="button"
              onClick={onCancelNewFolder}
              aria-label="Cancelar nueva carpeta"
              className="p-1 text-m3-on-surface-variant hover:text-m3-on-surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Inline Rename Form */}
        {renameTarget ? (
          <div className="p-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-primary/40 flex items-center gap-2 shrink-0">
            <span className="text-[11px] text-m3-on-surface-variant shrink-0">
              Renombrar:
            </span>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => onChangeRenameValue(e.target.value)}
              className="flex-1 bg-m3-surface border border-m3-outline-variant rounded-full px-3 py-1 text-xs text-m3-on-surface focus:outline-none focus:border-m3-primary"
            />
            <button
              type="button"
              onClick={onSubmitRename}
              className="px-3.5 py-1 rounded-full bg-m3-primary text-m3-on-primary text-xs font-semibold cursor-pointer"
            >
              Guardar
            </button>
            <button
              type="button"
              onClick={onCancelRename}
              aria-label="Cancelar renombrado"
              className="p-1 text-m3-on-surface-variant hover:text-m3-on-surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Metadata inspection drawer */}
        {inspectedMetadata ? (
          <div className="p-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/60 flex items-start justify-between gap-2 text-[11px] shrink-0">
            <div className="space-y-0.5 min-w-0">
              <div className="font-semibold text-m3-on-surface font-mono truncate">
                {inspectedMetadata.path}
              </div>
              <div className="text-m3-on-surface-variant flex items-center gap-3 flex-wrap">
                <span>Tipo: {inspectedMetadata.kind}</span>
                <span>Tamaño: {formatBytes(inspectedMetadata.sizeBytes)}</span>
                <span className="font-mono">
                  Permisos: {inspectedMetadata.permissions}
                </span>
                {inspectedMetadata.modifiedAt ? (
                  <span>Modificado: {inspectedMetadata.modifiedAt}</span>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onClearMetadata}
              aria-label="Cerrar metadatos"
              className="p-0.5 text-m3-on-surface-variant hover:text-m3-on-surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Android Directory Entries */}
        <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-m3-outline-variant/40 pr-1">
          {!canUseDevice ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2 text-m3-on-surface-variant">
              <Smartphone className="w-8 h-8 opacity-50" />
              <p className="text-xs font-medium text-m3-on-surface">
                Selecciona un dispositivo Android autorizado
              </p>
            </div>
          ) : isLoadingAndroid ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-m3-on-surface-variant">
              <Loader2 className="w-6 h-6 text-m3-primary animate-spin" />
              <span className="text-xs">Consultando directorio en Android...</span>
            </div>
          ) : androidError ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2.5">
              <ShieldAlert className="w-7 h-7 text-m3-tertiary" />
              <div className="text-xs font-semibold text-m3-on-surface">
                {androidError.message}
              </div>
              {androidError.details ? (
                <p className="text-[11px] text-m3-on-surface-variant max-w-md">
                  {androidError.details}
                </p>
              ) : null}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onLoadDir("/sdcard")}
                  className="px-3.5 py-1.5 rounded-full bg-m3-primary text-m3-on-primary text-xs font-medium cursor-pointer"
                >
                  Ir a /sdcard
                </button>
                <button
                  type="button"
                  onClick={() => onLoadDir(androidPath)}
                  className="px-3.5 py-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-xs text-m3-on-surface cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            </div>
          ) : !androidListing || androidListing.entries.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-m3-on-surface-variant">
              Este directorio de Android está vacío.
            </div>
          ) : (
            androidListing.entries.map((entry) => {
              const isSelected = selectedAndroidEntry?.path === entry.path;
              const isNavigableDir =
                entry.kind === "directory" || entry.kind === "symlink";

              return (
                <div
                  key={entry.path}
                  onClick={() => {
                    if (isNavigableDir) {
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
                    ) : entry.kind === "symlink" ? (
                      <Link2 className="w-4 h-4 text-m3-primary shrink-0" />
                    ) : (
                      <FileIcon className="w-4 h-4 text-m3-on-surface-variant shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] text-m3-on-surface truncate">
                        {entry.name}
                      </div>
                      {entry.modifiedAt ? (
                        <div className="text-[10px] text-m3-on-surface-variant">
                          {entry.modifiedAt}
                          {entry.sizeBytes != null
                            ? ` · ${formatBytes(entry.sizeBytes)}`
                            : ""}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {entry.kind === "file" ? (
                      <button
                        type="button"
                        disabled={isTransferring || !canDownloadToPc}
                        onClick={() => {
                          onSelectEntry(entry);
                          onDownloadEntry(entry);
                        }}
                        title="Descargar archivo a la carpeta actual del PC"
                        className="px-2.5 py-1 rounded-full bg-m3-surface-container-high hover:bg-m3-primary hover:text-m3-on-primary border border-m3-outline-variant/60 text-[10.5px] font-medium text-m3-on-surface flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Download className="w-3 h-3" />
                        <span>Al PC</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={isLoadingMeta}
                      onClick={() => onInspectMetadata(entry)}
                      aria-label="Consultar metadatos"
                      title="Consultar metadatos (stat)"
                      className="p-1 rounded-full hover:bg-m3-surface-container-high text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onStartRename(entry)}
                      aria-label="Renombrar"
                      title="Renombrar"
                      className="p-1 rounded-full hover:bg-m3-surface-container-high text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestDelete(entry)}
                      aria-label="Eliminar"
                      title="Eliminar"
                      className="p-1 rounded-full hover:bg-m3-error-container/60 text-m3-on-surface-variant hover:text-m3-error transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
