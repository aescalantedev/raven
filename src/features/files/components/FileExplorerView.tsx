import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Download,
  Edit3,
  File as FileIcon,
  Folder,
  FolderPlus,
  HardDrive,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import type {
  AndroidDirectoryListing,
  AndroidFsEntry,
  AndroidPathMetadata,
  FileTransferDirection,
  FileTransferProgress,
  LocalDirectoryListing,
  LocalFsEntry,
} from "../../../services/ipc/contracts";
import { filesIpcService } from "../../../services/ipc/filesIpc.service";

interface FileExplorerViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

const ANDROID_QUICK_PATHS = [
  { label: "Interno (/sdcard)", path: "/sdcard" },
  { label: "Download", path: "/sdcard/Download" },
  { label: "DCIM", path: "/sdcard/DCIM" },
  { label: "Pictures", path: "/sdcard/Pictures" },
  { label: "Movies", path: "/sdcard/Movies" },
  { label: "Documents", path: "/sdcard/Documents" },
  { label: "Raíz (/)", path: "/" },
];

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || bytes < 0) return "—";
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function FileExplorerView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
}: FileExplorerViewProps) {
  // Local PC state
  const [localListing, setLocalListing] =
    useState<LocalDirectoryListing | null>(null);
  const [isLoadingLocal, setIsLoadingLocal] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedLocalEntry, setSelectedLocalEntry] =
    useState<LocalFsEntry | null>(null);

  // Android state
  const [androidPath, setAndroidPath] = useState<string>("/sdcard");
  const [androidListing, setAndroidListing] =
    useState<AndroidDirectoryListing | null>(null);
  const [isLoadingAndroid, setIsLoadingAndroid] = useState<boolean>(false);
  const [androidError, setAndroidError] = useState<{
    code: string;
    message: string;
    details?: string | null;
  } | null>(null);
  const [selectedAndroidEntry, setSelectedAndroidEntry] =
    useState<AndroidFsEntry | null>(null);

  // On-demand metadata modal/drawer state
  const [inspectedMetadata, setInspectedMetadata] =
    useState<AndroidPathMetadata | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = useState<boolean>(false);

  // Android operations dialogs (New Folder, Rename, Delete, Overwrite Confirmation)
  const [showNewFolderForm, setShowNewFolderForm] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>("");

  const [renameTarget, setRenameTarget] = useState<AndroidFsEntry | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");

  const [deleteTarget, setDeleteTarget] = useState<AndroidFsEntry | null>(null);

  // Transfer progress & Overwrite confirmation
  const [transferProgress, setTransferProgress] =
    useState<FileTransferProgress | null>(null);
  const [isTransferring, setIsTransferring] = useState<boolean>(false);
  const [pendingOverwriteTransfer, setPendingOverwriteTransfer] = useState<{
    direction: FileTransferDirection;
    sourcePath: string;
    destinationDir: string;
    conflictMessage: string;
  } | null>(null);

  const [noticeBanner, setNoticeBanner] = useState<{
    kind: "success" | "error";
    message: string;
    details?: string | null;
  } | null>(null);

  const loadLocalDir = useCallback(async (targetPath?: string | null) => {
    setIsLoadingLocal(true);
    setLocalError(null);
    const res = await filesIpcService.listLocalDirectory(targetPath);
    setIsLoadingLocal(false);
    if (res.ok) {
      setLocalListing(res.data);
      setSelectedLocalEntry(null);
    } else {
      setLocalError(res.error.message);
    }
  }, []);

  const loadAndroidDir = useCallback(
    async (targetPath: string) => {
      if (!selectedSerial || !isDeviceAuthorized) {
        setAndroidListing(null);
        setSelectedAndroidEntry(null);
        setAndroidError(null);
        return;
      }

      setIsLoadingAndroid(true);
      setAndroidError(null);
      const res = await filesIpcService.listAndroidDirectory(
        targetPath,
        selectedSerial,
      );
      setIsLoadingAndroid(false);

      if (res.ok) {
        setAndroidPath(res.data.currentPath);
        setAndroidListing(res.data);
        setSelectedAndroidEntry(null);
      } else {
        setAndroidListing(null);
        setSelectedAndroidEntry(null);
        setAndroidError({
          code: res.error.code,
          message: res.error.message,
          details: res.error.details,
        });
      }
    },
    [isDeviceAuthorized, selectedSerial],
  );

  // Load initial local directory on mount
  useEffect(() => {
    void loadLocalDir(null);
  }, [loadLocalDir]);

  // Invalidate Android directory state whenever selectedSerial changes
  useEffect(() => {
    setAndroidListing(null);
    setSelectedAndroidEntry(null);
    setInspectedMetadata(null);
    setDeleteTarget(null);
    setRenameTarget(null);
    setPendingOverwriteTransfer(null);
    setNoticeBanner(null);
    if (selectedSerial && isDeviceAuthorized) {
      void loadAndroidDir("/sdcard");
    }
  }, [isDeviceAuthorized, loadAndroidDir, selectedSerial]);

  // Execute file transfer (`pc_to_android` or `android_to_pc`)
  const executeTransfer = async (
    direction: FileTransferDirection,
    sourcePath: string,
    destinationDir: string,
    allowOverwrite: boolean,
  ) => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTransferring(true);
    setPendingOverwriteTransfer(null);
    setNoticeBanner(null);

    const res = await filesIpcService.transferFile(
      {
        direction,
        sourcePath,
        destinationDir,
        allowOverwrite,
        serial: selectedSerial,
      },
      (progress) => {
        setTransferProgress(progress);
      },
    );

    setIsTransferring(false);

    if (res.ok) {
      setTransferProgress(res.data);
      setNoticeBanner({
        kind: "success",
        message: res.data.message,
        details: `Destino: ${res.data.destinationPath}`,
      });
      if (direction === "pc_to_android") {
        await loadAndroidDir(androidPath);
      } else if (localListing) {
        await loadLocalDir(localListing.currentPath);
      }
    } else if (res.error.code === "overwrite_conflict") {
      setPendingOverwriteTransfer({
        direction,
        sourcePath,
        destinationDir,
        conflictMessage: res.error.message,
      });
    } else {
      setNoticeBanner({
        kind: "error",
        message: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handleUploadSelectedLocalFile = () => {
    if (!selectedLocalEntry || selectedLocalEntry.kind !== "file") return;
    const targetAndroidDir = androidListing?.currentPath ?? androidPath;
    void executeTransfer(
      "pc_to_android",
      selectedLocalEntry.path,
      targetAndroidDir,
      false,
    );
  };

  const handlePickAndUploadFromDialog = async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    const picked = await filesIpcService.pickUploadFile();
    if (picked.ok && picked.data) {
      const targetAndroidDir = androidListing?.currentPath ?? androidPath;
      await executeTransfer(
        "pc_to_android",
        picked.data,
        targetAndroidDir,
        false,
      );
    }
  };

  const handleDownloadSelectedAndroidFile = () => {
    if (
      !selectedAndroidEntry ||
      selectedAndroidEntry.kind !== "file" ||
      !localListing
    ) {
      return;
    }
    void executeTransfer(
      "android_to_pc",
      selectedAndroidEntry.path,
      localListing.currentPath,
      false,
    );
  };

  const handleCreateFolder = async () => {
    if (!selectedSerial || !newFolderName.trim()) return;
    const parent = androidListing?.currentPath ?? androidPath;
    const res = await filesIpcService.createAndroidDirectory(
      parent,
      newFolderName.trim(),
      selectedSerial,
    );
    if (res.ok) {
      setShowNewFolderForm(false);
      setNewFolderName("");
      setNoticeBanner({
        kind: "success",
        message: `Carpeta creada en ${res.data}`,
      });
      await loadAndroidDir(parent);
    } else {
      setNoticeBanner({
        kind: "error",
        message: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handleRenameAndroidEntry = async (allowOverwrite: boolean) => {
    if (!selectedSerial || !renameTarget || !renameValue.trim()) return;
    const res = await filesIpcService.renameAndroidEntry(
      renameTarget.path,
      renameValue.trim(),
      allowOverwrite,
      selectedSerial,
    );
    if (res.ok) {
      setRenameTarget(null);
      setRenameValue("");
      setNoticeBanner({
        kind: "success",
        message: `Elemento renombrado a '${res.data}'.`,
      });
      await loadAndroidDir(androidListing?.currentPath ?? androidPath);
    } else {
      setNoticeBanner({
        kind: "error",
        message: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handleConfirmDeleteAndroidEntry = async () => {
    if (!selectedSerial || !deleteTarget) return;
    const target = deleteTarget;
    const res = await filesIpcService.deleteAndroidEntry(
      target.path,
      target.kind,
      selectedSerial,
    );
    setDeleteTarget(null);
    if (res.ok) {
      setNoticeBanner({
        kind: "success",
        message: `Se eliminó '${target.path}' correctamente.`,
      });
      await loadAndroidDir(androidListing?.currentPath ?? androidPath);
    } else {
      setNoticeBanner({
        kind: "error",
        message: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handleInspectMetadata = async (entry: AndroidFsEntry) => {
    if (!selectedSerial) return;
    setIsLoadingMeta(true);
    const res = await filesIpcService.getAndroidPathMetadata(
      entry.path,
      selectedSerial,
    );
    setIsLoadingMeta(false);
    if (res.ok) {
      setInspectedMetadata(res.data);
    } else {
      setNoticeBanner({
        kind: "error",
        message: res.error.message,
        details: res.error.details,
      });
    }
  };

  return (
    <div className="flex flex-col gap-3 h-full w-full min-h-0 min-w-0">
      {/* Top notifications / Overwrite confirmation / Delete confirmation bar */}
      {noticeBanner ? (
        <div
          className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs shrink-0 ${
            noticeBanner.kind === "success"
              ? "bg-raven-success/10 border-raven-success/35 text-raven-success"
              : "bg-raven-danger/10 border-raven-danger/35 text-raven-danger"
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {noticeBanner.kind === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-semibold truncate">
              {noticeBanner.message}
            </span>
            {noticeBanner.details ? (
              <span className="text-[11px] opacity-85 truncate font-mono">
                ({noticeBanner.details})
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setNoticeBanner(null)}
            className="p-0.5 opacity-80 hover:opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : null}

      {pendingOverwriteTransfer ? (
        <div className="p-3 rounded-xl bg-raven-warning/10 border border-raven-warning/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-raven-warning shrink-0" />
            <div className="text-xs text-raven-text min-w-0">
              <div className="font-semibold text-raven-warning">
                Conflicto de sobrescritura detectado
              </div>
              <div className="text-[11px] truncate">
                {pendingOverwriteTransfer.conflictMessage} ¿Deseas sobrescribir el archivo existente?
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingOverwriteTransfer(null)}
              className="px-2.5 py-1 rounded-md bg-raven-elevated border border-raven-border text-[11px] text-raven-text cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                void executeTransfer(
                  pendingOverwriteTransfer.direction,
                  pendingOverwriteTransfer.sourcePath,
                  pendingOverwriteTransfer.destinationDir,
                  true,
                )
              }
              className="px-3 py-1 rounded-md bg-raven-warning text-black text-[11px] font-semibold cursor-pointer"
            >
              Sobrescribir archivo
            </button>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="p-3 rounded-xl bg-raven-danger/10 border border-raven-danger/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trash2 className="w-4 h-4 text-raven-danger shrink-0" />
            <div className="text-xs text-raven-text min-w-0">
              <div className="font-semibold text-raven-danger">
                Confirmar eliminación en {deviceLabel ?? selectedSerial}
              </div>
              <div className="text-[11px] truncate">
                ¿Eliminar permanentemente{" "}
                <span className="font-mono font-semibold">
                  {deleteTarget.path}
                </span>
                ?{" "}
                {deleteTarget.kind === "directory"
                  ? "(Solo se eliminará si la carpeta está vacía)."
                  : ""}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-2.5 py-1 rounded-md bg-raven-elevated border border-raven-border text-[11px] text-raven-text cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmDeleteAndroidEntry()}
              className="px-3 py-1 rounded-md bg-raven-danger text-white text-[11px] font-semibold cursor-pointer"
            >
              Confirmar eliminación
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Dual-Pane Grid: PC (Left) <-> Android (Right) */}
      <div className="flex-1 min-h-0 grid grid-cols-12 gap-3.5">
        {/* LEFT PANE: PC (Este equipo) */}
        <div className="col-span-6 flex flex-col min-h-0 min-w-0">
          <PanelCard
            title="PC (Este equipo)"
            icon={<HardDrive className="w-4 h-4" />}
            headerRight={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handlePickAndUploadFromDialog()}
                  disabled={
                    !selectedSerial || !isDeviceAuthorized || isTransferring
                  }
                  title="Elegir cualquier archivo del PC y subirlo a la carpeta actual de Android"
                  className="px-2 py-1 rounded-md bg-raven-accent/15 hover:bg-raven-accent/25 border border-raven-accent/40 text-raven-accent text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Upload className="w-3 h-3" />
                  <span>Subir archivo...</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void loadLocalDir(localListing?.currentPath ?? null)
                  }
                  disabled={isLoadingLocal}
                  title="Actualizar carpeta local"
                  className="p-1.5 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoadingLocal ? "animate-spin text-raven-accent" : ""}`}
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
                      onClick={() => void loadLocalDir(qf.path)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border shrink-0 transition-colors cursor-pointer ${
                        isCurrent
                          ? "bg-raven-accent/15 border-raven-accent/60 text-raven-text"
                          : "bg-raven-elevated/70 hover:bg-raven-elevated border-raven-border text-raven-muted hover:text-raven-text"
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
                  localListing?.parentPath &&
                  void loadLocalDir(localListing.parentPath)
                }
                title="Directorio superior en PC"
                className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent/50 text-raven-muted hover:text-raven-text disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-raven-bg/80 border border-raven-border text-[11px] font-mono text-raven-text truncate">
                {localListing?.currentPath ?? "Cargando..."}
              </div>
            </div>

            {/* PC Entries List */}
            <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-raven-border/50 pr-1">
              {localError ? (
                <div className="p-6 text-center text-xs text-raven-danger">
                  {localError}
                </div>
              ) : !localListing ? (
                <div className="h-full flex items-center justify-center">
                  <Loader2 className="w-5 h-5 text-raven-accent animate-spin" />
                </div>
              ) : localListing.entries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-raven-muted">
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
                          void loadLocalDir(entry.path);
                        } else {
                          setSelectedLocalEntry(entry);
                        }
                      }}
                      className={`flex items-center justify-between gap-2 py-2 px-2 rounded-lg transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-raven-accent/15 border border-raven-accent/45"
                          : "hover:bg-raven-elevated/50"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {entry.kind === "directory" ? (
                          <Folder className="w-4 h-4 text-[#F5AE60] fill-[#F5AE60]/25 shrink-0" />
                        ) : (
                          <FileIcon className="w-4 h-4 text-raven-muted shrink-0" />
                        )}
                        <span className="text-[12px] text-raven-text truncate">
                          {entry.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10.5px] text-raven-muted tabular-nums">
                          {entry.kind === "file"
                            ? formatBytes(entry.sizeBytes)
                            : "Carpeta"}
                        </span>
                        {entry.kind === "file" && isSelected ? (
                          <button
                            type="button"
                            disabled={
                              !selectedSerial ||
                              !isDeviceAuthorized ||
                              isTransferring
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUploadSelectedLocalFile();
                            }}
                            className="px-2 py-0.5 rounded bg-raven-accent hover:bg-raven-accent-hover text-white text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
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

        {/* RIGHT PANE: Android Device Explorer */}
        <div className="col-span-6 flex flex-col min-h-0 min-w-0">
          <PanelCard
            title={
              deviceLabel
                ? `Android · ${deviceLabel}`
                : "Almacenamiento Android"
            }
            icon={<Smartphone className="w-4 h-4" />}
            headerRight={
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!selectedSerial || !isDeviceAuthorized}
                  onClick={() => setShowNewFolderForm((prev) => !prev)}
                  title="Crear nueva carpeta en el directorio actual de Android"
                  className="px-2 py-1 rounded-md bg-raven-elevated hover:border-raven-accent/50 border border-raven-border text-[11px] font-medium text-raven-text flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-raven-gold" />
                  <span>Nueva carpeta</span>
                </button>
                <button
                  type="button"
                  disabled={
                    !selectedSerial || !isDeviceAuthorized || isLoadingAndroid
                  }
                  onClick={() => void loadAndroidDir(androidPath)}
                  title="Actualizar directorio de Android"
                  className="p-1.5 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 text-raven-muted hover:text-raven-text transition-colors cursor-pointer disabled:opacity-40"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isLoadingAndroid ? "animate-spin text-raven-accent" : ""}`}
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
                    disabled={!selectedSerial || !isDeviceAuthorized}
                    onClick={() => void loadAndroidDir(qp.path)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
                      active
                        ? "bg-raven-accent/15 border-raven-accent/60 text-raven-text"
                        : "bg-raven-elevated/70 hover:bg-raven-elevated border-raven-border text-raven-muted hover:text-raven-text"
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
                disabled={
                  !selectedSerial ||
                  !isDeviceAuthorized ||
                  !androidListing?.parentPath ||
                  isLoadingAndroid
                }
                onClick={() =>
                  androidListing?.parentPath &&
                  void loadAndroidDir(androidListing.parentPath)
                }
                title="Subir al directorio superior en Android"
                className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent/50 text-raven-muted hover:text-raven-text disabled:opacity-40 transition-colors cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <div className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-raven-bg/80 border border-raven-border text-[11px] font-mono text-raven-text truncate">
                {androidListing?.currentPath ?? androidPath}
              </div>
            </div>

            {/* Inline New Folder Form */}
            {showNewFolderForm ? (
              <div className="p-2.5 rounded-lg bg-raven-bg/90 border border-raven-accent/40 flex items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nombre de la nueva carpeta..."
                  className="flex-1 bg-raven-surface border border-raven-border rounded-md px-2.5 py-1 text-xs text-raven-text focus:outline-none focus:border-raven-accent"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateFolder()}
                  className="px-3 py-1 rounded-md bg-raven-accent text-white text-xs font-semibold cursor-pointer"
                >
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewFolderForm(false);
                    setNewFolderName("");
                  }}
                  className="p-1 text-raven-muted hover:text-raven-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {/* Inline Rename Form */}
            {renameTarget ? (
              <div className="p-2.5 rounded-lg bg-raven-bg/90 border border-raven-accent/40 flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-raven-muted shrink-0">
                  Renombrar:
                </span>
                <input
                  type="text"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  className="flex-1 bg-raven-surface border border-raven-border rounded-md px-2.5 py-1 text-xs text-raven-text focus:outline-none focus:border-raven-accent"
                />
                <button
                  type="button"
                  onClick={() => void handleRenameAndroidEntry(false)}
                  className="px-3 py-1 rounded-md bg-raven-accent text-white text-xs font-semibold cursor-pointer"
                >
                  Guardar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenameTarget(null);
                    setRenameValue("");
                  }}
                  className="p-1 text-raven-muted hover:text-raven-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {/* Metadata inspection drawer */}
            {inspectedMetadata ? (
              <div className="p-2.5 rounded-lg bg-raven-bg/90 border border-raven-border flex items-start justify-between gap-2 text-[11px] shrink-0">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-raven-text font-mono truncate">
                    {inspectedMetadata.path}
                  </div>
                  <div className="text-raven-muted flex items-center gap-3 flex-wrap">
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
                  onClick={() => setInspectedMetadata(null)}
                  className="p-0.5 text-raven-muted hover:text-raven-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null}

            {/* Android Directory Entries */}
            <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-raven-border/50 pr-1">
              {!selectedSerial || !isDeviceAuthorized ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2 text-raven-muted">
                  <Smartphone className="w-8 h-8 text-raven-muted/50" />
                  <p className="text-xs font-medium text-raven-text">
                    Selecciona un dispositivo Android autorizado
                  </p>
                  <p className="text-[11px] max-w-xs">
                    El explorador de archivos consultará en tiempo real los directorios compartidos del dispositivo seleccionado.
                  </p>
                </div>
              ) : isLoadingAndroid ? (
                <div className="h-full flex flex-col items-center justify-center gap-2 text-raven-muted">
                  <Loader2 className="w-6 h-6 text-raven-accent animate-spin" />
                  <span className="text-xs">
                    Consultando directorio en Android...
                  </span>
                </div>
              ) : androidError ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2.5">
                  <ShieldAlert className="w-7 h-7 text-raven-warning" />
                  <div className="text-xs font-semibold text-raven-text">
                    {androidError.message}
                  </div>
                  {androidError.details ? (
                    <p className="text-[11px] text-raven-muted max-w-md">
                      {androidError.details}
                    </p>
                  ) : null}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void loadAndroidDir("/sdcard")}
                      className="px-3 py-1.5 rounded-lg bg-raven-accent text-white text-xs font-medium cursor-pointer"
                    >
                      Ir a /sdcard
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadAndroidDir(androidPath)}
                      className="px-3 py-1.5 rounded-lg bg-raven-elevated border border-raven-border text-xs text-raven-text cursor-pointer"
                    >
                      Reintentar
                    </button>
                  </div>
                </div>
              ) : !androidListing || androidListing.entries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-raven-muted">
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
                          void loadAndroidDir(entry.path);
                        } else {
                          setSelectedAndroidEntry(entry);
                        }
                      }}
                      className={`flex items-center justify-between gap-2 py-2 px-2 rounded-lg transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-raven-accent/15 border border-raven-accent/45"
                          : "hover:bg-raven-elevated/50"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {entry.kind === "directory" ? (
                          <Folder className="w-4 h-4 text-[#F5AE60] fill-[#F5AE60]/25 shrink-0" />
                        ) : entry.kind === "symlink" ? (
                          <Link2 className="w-4 h-4 text-raven-accent shrink-0" />
                        ) : (
                          <FileIcon className="w-4 h-4 text-raven-muted shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] text-raven-text truncate">
                            {entry.name}
                          </div>
                          {entry.modifiedAt ? (
                            <div className="text-[10px] text-raven-muted">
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
                            disabled={isTransferring || !localListing}
                            onClick={() => {
                              setSelectedAndroidEntry(entry);
                              if (localListing) {
                                void executeTransfer(
                                  "android_to_pc",
                                  entry.path,
                                  localListing.currentPath,
                                  false,
                                );
                              }
                            }}
                            title="Descargar archivo a la carpeta actual del PC"
                            className="px-2 py-1 rounded bg-raven-elevated hover:bg-raven-accent hover:text-white border border-raven-border text-[10.5px] font-medium text-raven-text flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <Download className="w-3 h-3" />
                            <span>Al PC</span>
                          </button>
                        ) : null}

                        <button
                          type="button"
                          disabled={isLoadingMeta}
                          onClick={() => void handleInspectMetadata(entry)}
                          title="Consultar metadatos (stat)"
                          className="p-1 rounded hover:bg-raven-elevated text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(entry);
                            setRenameValue(entry.name);
                          }}
                          title="Renombrar"
                          className="p-1 rounded hover:bg-raven-elevated text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          title="Eliminar"
                          className="p-1 rounded hover:bg-raven-danger/20 text-raven-muted hover:text-raven-danger transition-colors cursor-pointer"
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
      </div>

      {/* Bottom Transfer & Android Limitations Bar */}
      <div className="px-3.5 py-2.5 rounded-xl bg-raven-surface border border-raven-border flex items-center justify-between gap-4 shrink-0">
        {transferProgress &&
        (isTransferring || transferProgress.state === "running") ? (
          <div className="flex-1 flex items-center gap-3 min-w-0">
            <Loader2 className="w-4 h-4 text-raven-accent animate-spin shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-raven-text truncate">
                  {transferProgress.message}
                </span>
                <span className="text-[11px] text-raven-accent font-mono">
                  {transferProgress.progressPercent}%
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-raven-bg overflow-hidden">
                <div
                  style={{ width: `${transferProgress.progressPercent}%` }}
                  className="h-full bg-raven-accent transition-all duration-300"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void filesIpcService.cancelTransfer()}
              className="px-2.5 py-1 rounded-md bg-raven-danger/15 hover:bg-raven-danger/25 border border-raven-danger/40 text-raven-danger text-[11px] font-semibold cursor-pointer shrink-0"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between w-full gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-[11px] text-raven-muted">
              <ArrowLeftRight className="w-3.5 h-3.5 text-raven-accent shrink-0" />
              <span>
                Selecciona un archivo del PC para enviarlo a{" "}
                <span className="font-mono text-raven-text">{androidPath}</span>{" "}
                o pulsa <span className="text-raven-text font-medium">Al PC</span> en cualquier archivo de Android para descargarlo a{" "}
                <span className="font-mono text-raven-text">
                  {localListing?.currentPath ?? "Descargas"}
                </span>
                .
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedAndroidEntry?.kind === "file" ? (
                <button
                  type="button"
                  disabled={isTransferring || !localListing}
                  onClick={handleDownloadSelectedAndroidFile}
                  className="px-2.5 py-1 rounded-md bg-raven-accent hover:bg-raven-accent-hover text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Descargar {selectedAndroidEntry.name}</span>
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
