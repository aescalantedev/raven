import { useCallback, useEffect, useState } from "react";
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

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || bytes < 0) return "—";
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export interface PendingOverwriteTransfer {
  direction: FileTransferDirection;
  sourcePath: string;
  destinationDir: string;
  conflictMessage: string;
}

export interface FileExplorerNotice {
  kind: "success" | "error";
  message: string;
  details?: string | null;
}

interface UseFileExplorerOptions {
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
}

export function useFileExplorer({
  selectedSerial,
  isDeviceAuthorized,
}: UseFileExplorerOptions) {
  const [localListing, setLocalListing] =
    useState<LocalDirectoryListing | null>(null);
  const [isLoadingLocal, setIsLoadingLocal] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedLocalEntry, setSelectedLocalEntry] =
    useState<LocalFsEntry | null>(null);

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

  const [inspectedMetadata, setInspectedMetadata] =
    useState<AndroidPathMetadata | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = useState<boolean>(false);

  const [showNewFolderForm, setShowNewFolderForm] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>("");
  const [renameTarget, setRenameTarget] = useState<AndroidFsEntry | null>(null);
  const [renameValue, setRenameValue] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<AndroidFsEntry | null>(null);

  const [transferProgress, setTransferProgress] =
    useState<FileTransferProgress | null>(null);
  const [isTransferring, setIsTransferring] = useState<boolean>(false);
  const [pendingOverwriteTransfer, setPendingOverwriteTransfer] =
    useState<PendingOverwriteTransfer | null>(null);

  const [noticeBanner, setNoticeBanner] = useState<FileExplorerNotice | null>(
    null,
  );

  const loadLocalDir = useCallback(async (targetPath?: string | null) => {
    setIsLoadingLocal(true);
    setLocalError(null);
    const result = await filesIpcService.listLocalDirectory(targetPath);
    setIsLoadingLocal(false);
    if (result.ok) {
      setLocalListing(result.data);
      setSelectedLocalEntry(null);
    } else {
      setLocalError(result.error.message);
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
      const result = await filesIpcService.listAndroidDirectory(
        targetPath,
        selectedSerial,
      );
      setIsLoadingAndroid(false);

      if (result.ok) {
        setAndroidPath(result.data.currentPath);
        setAndroidListing(result.data);
        setSelectedAndroidEntry(null);
      } else {
        setAndroidListing(null);
        setSelectedAndroidEntry(null);
        setAndroidError({
          code: result.error.code,
          message: result.error.message,
          details: result.error.details,
        });
      }
    },
    [isDeviceAuthorized, selectedSerial],
  );

  useEffect(() => {
    void loadLocalDir(null);
  }, [loadLocalDir]);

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

  const executeTransfer = useCallback(
    async (
      direction: FileTransferDirection,
      sourcePath: string,
      destinationDir: string,
      allowOverwrite: boolean,
    ) => {
      if (!selectedSerial || !isDeviceAuthorized) return;
      setIsTransferring(true);
      setPendingOverwriteTransfer(null);
      setNoticeBanner(null);

      const result = await filesIpcService.transferFile(
        {
          direction,
          sourcePath,
          destinationDir,
          allowOverwrite,
          serial: selectedSerial,
        },
        (progress) => setTransferProgress(progress),
      );

      setIsTransferring(false);

      if (result.ok) {
        setTransferProgress(result.data);
        setNoticeBanner({
          kind: "success",
          message: result.data.message,
          details: `Destino: ${result.data.destinationPath}`,
        });
        if (direction === "pc_to_android") {
          await loadAndroidDir(androidPath);
        } else if (localListing) {
          await loadLocalDir(localListing.currentPath);
        }
      } else if (result.error.code === "overwrite_conflict") {
        setPendingOverwriteTransfer({
          direction,
          sourcePath,
          destinationDir,
          conflictMessage: result.error.message,
        });
      } else {
        setNoticeBanner({
          kind: "error",
          message: result.error.message,
          details: result.error.details,
        });
      }
    },
    [
      androidPath,
      isDeviceAuthorized,
      loadAndroidDir,
      loadLocalDir,
      localListing,
      selectedSerial,
    ],
  );

  const handleUploadSelectedLocalFile = useCallback(() => {
    if (!selectedLocalEntry || selectedLocalEntry.kind !== "file") return;
    const targetAndroidDir = androidListing?.currentPath ?? androidPath;
    void executeTransfer(
      "pc_to_android",
      selectedLocalEntry.path,
      targetAndroidDir,
      false,
    );
  }, [androidListing?.currentPath, androidPath, executeTransfer, selectedLocalEntry]);

  const handlePickAndUploadFromDialog = useCallback(async () => {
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
  }, [
    androidListing?.currentPath,
    androidPath,
    executeTransfer,
    isDeviceAuthorized,
    selectedSerial,
  ]);

  const handleDownloadSelectedAndroidFile = useCallback(() => {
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
  }, [executeTransfer, localListing, selectedAndroidEntry]);

  const handleCreateFolder = useCallback(async () => {
    if (!selectedSerial || !newFolderName.trim()) return;
    const parent = androidListing?.currentPath ?? androidPath;
    const result = await filesIpcService.createAndroidDirectory(
      parent,
      newFolderName.trim(),
      selectedSerial,
    );
    if (result.ok) {
      setShowNewFolderForm(false);
      setNewFolderName("");
      setNoticeBanner({
        kind: "success",
        message: `Carpeta creada en ${result.data}`,
      });
      await loadAndroidDir(parent);
    } else {
      setNoticeBanner({
        kind: "error",
        message: result.error.message,
        details: result.error.details,
      });
    }
  }, [
    androidListing?.currentPath,
    androidPath,
    loadAndroidDir,
    newFolderName,
    selectedSerial,
  ]);

  const handleRenameAndroidEntry = useCallback(
    async (allowOverwrite: boolean) => {
      if (!selectedSerial || !renameTarget || !renameValue.trim()) return;
      const result = await filesIpcService.renameAndroidEntry(
        renameTarget.path,
        renameValue.trim(),
        allowOverwrite,
        selectedSerial,
      );
      if (result.ok) {
        setRenameTarget(null);
        setRenameValue("");
        setNoticeBanner({
          kind: "success",
          message: `Elemento renombrado a '${result.data}'.`,
        });
        await loadAndroidDir(androidListing?.currentPath ?? androidPath);
      } else {
        setNoticeBanner({
          kind: "error",
          message: result.error.message,
          details: result.error.details,
        });
      }
    },
    [
      androidListing?.currentPath,
      androidPath,
      loadAndroidDir,
      renameTarget,
      renameValue,
      selectedSerial,
    ],
  );

  const handleConfirmDeleteAndroidEntry = useCallback(async () => {
    if (!selectedSerial || !deleteTarget) return;
    const target = deleteTarget;
    const result = await filesIpcService.deleteAndroidEntry(
      target.path,
      target.kind,
      selectedSerial,
    );
    setDeleteTarget(null);
    if (result.ok) {
      setNoticeBanner({
        kind: "success",
        message: `Se eliminó '${target.path}' correctamente.`,
      });
      await loadAndroidDir(androidListing?.currentPath ?? androidPath);
    } else {
      setNoticeBanner({
        kind: "error",
        message: result.error.message,
        details: result.error.details,
      });
    }
  }, [
    androidListing?.currentPath,
    androidPath,
    deleteTarget,
    loadAndroidDir,
    selectedSerial,
  ]);

  const handleInspectMetadata = useCallback(
    async (entry: AndroidFsEntry) => {
      if (!selectedSerial) return;
      setIsLoadingMeta(true);
      const result = await filesIpcService.getAndroidPathMetadata(
        entry.path,
        selectedSerial,
      );
      setIsLoadingMeta(false);
      if (result.ok) {
        setInspectedMetadata(result.data);
      } else {
        setNoticeBanner({
          kind: "error",
          message: result.error.message,
          details: result.error.details,
        });
      }
    },
    [selectedSerial],
  );

  return {
    localListing,
    isLoadingLocal,
    localError,
    selectedLocalEntry,
    setSelectedLocalEntry,
    androidPath,
    androidListing,
    isLoadingAndroid,
    androidError,
    selectedAndroidEntry,
    setSelectedAndroidEntry,
    inspectedMetadata,
    setInspectedMetadata,
    isLoadingMeta,
    showNewFolderForm,
    setShowNewFolderForm,
    newFolderName,
    setNewFolderName,
    renameTarget,
    setRenameTarget,
    renameValue,
    setRenameValue,
    deleteTarget,
    setDeleteTarget,
    transferProgress,
    isTransferring,
    pendingOverwriteTransfer,
    setPendingOverwriteTransfer,
    noticeBanner,
    setNoticeBanner,
    loadLocalDir,
    loadAndroidDir,
    executeTransfer,
    handleUploadSelectedLocalFile,
    handlePickAndUploadFromDialog,
    handleDownloadSelectedAndroidFile,
    handleCreateFolder,
    handleRenameAndroidEntry,
    handleConfirmDeleteAndroidEntry,
    handleInspectMetadata,
  };
}
