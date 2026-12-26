import { useCallback, useEffect, useMemo, useState } from "react";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import type {
  MediaCaptureItem,
  RecordingStatus,
} from "../../../services/ipc/contracts";

export type MediaFilter =
  | "all"
  | "screenshot"
  | "photo"
  | "screen_recording"
  | "camera_recording";

export interface CapturesBannerNotice {
  kind: "success" | "error" | "info";
  title: string;
  details?: string | null;
}

export function formatCaptureBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatCaptureDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

interface UseCapturesGalleryOptions {
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
}

export function useCapturesGallery({
  selectedSerial,
  isDeviceAuthorized,
}: UseCapturesGalleryOptions) {
  const [items, setItems] = useState<MediaCaptureItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filter, setFilter] = useState<MediaFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [isTakingScreenshot, setIsTakingScreenshot] = useState<boolean>(false);
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>({
    isRecording: false,
    elapsedSeconds: 0,
  });
  const [isTogglingRecording, setIsTogglingRecording] =
    useState<boolean>(false);

  const [previewItem, setPreviewItem] = useState<MediaCaptureItem | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] =
    useState<MediaCaptureItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [bannerNotice, setBannerNotice] =
    useState<CapturesBannerNotice | null>(null);

  const loadGallery = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    const result = await capturesIpcService.listCaptures();
    setIsLoading(false);
    if (result.ok) {
      setItems(result.data);
    } else {
      setErrorMsg(result.error.message);
    }
  }, []);

  const refreshRecordingStatus = useCallback(async () => {
    const result = await capturesIpcService.getRecordingStatus();
    if (result.ok) {
      setRecordingStatus(result.data);
    }
  }, []);

  useEffect(() => {
    void loadGallery();
    void refreshRecordingStatus();
  }, [loadGallery, refreshRecordingStatus]);

  useEffect(() => {
    if (!recordingStatus.isRecording) return;
    const interval = setInterval(() => {
      void refreshRecordingStatus();
    }, 1000);
    return () => clearInterval(interval);
  }, [recordingStatus.isRecording, refreshRecordingStatus]);

  const handleTakeScreenshot = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTakingScreenshot(true);
    setBannerNotice(null);
    const result = await capturesIpcService.takeScreenshot(selectedSerial);
    setIsTakingScreenshot(false);

    if (result.ok) {
      setBannerNotice({
        kind: "success",
        title: "Captura de pantalla guardada",
        details: `${result.data.fileName} (${result.data.width ?? 0} x ${result.data.height ?? 0} px)`,
      });
      setPreviewItem(result.data);
      void loadGallery();
    } else {
      setBannerNotice({
        kind: "error",
        title: "Error al tomar captura de pantalla",
        details: result.error.message,
      });
    }
  }, [isDeviceAuthorized, loadGallery, selectedSerial]);

  const handleToggleRecording = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTogglingRecording(true);
    setBannerNotice(null);

    if (recordingStatus.isRecording) {
      const result = await capturesIpcService.stopRecording(selectedSerial);
      setIsTogglingRecording(false);
      if (result.ok) {
        setBannerNotice({
          kind: "success",
          title: "Grabación guardada con éxito",
          details: `${result.data.fileName} (${result.data.durationSeconds ?? 0} s)`,
        });
        setRecordingStatus({ isRecording: false, elapsedSeconds: 0 });
        setPreviewItem(result.data);
        void loadGallery();
      } else {
        setBannerNotice({
          kind: "error",
          title: "Error al detener la grabación",
          details: result.error.message,
        });
        void refreshRecordingStatus();
      }
      return;
    }

    const result = await capturesIpcService.startRecording(selectedSerial);
    setIsTogglingRecording(false);
    if (result.ok) {
      setRecordingStatus(result.data);
      setBannerNotice({
        kind: "info",
        title: "Grabación iniciada en el dispositivo",
        details:
          "Guardando temporalmente en Android y en espera de finalización.",
      });
    } else {
      setBannerNotice({
        kind: "error",
        title: "No se pudo iniciar la grabación",
        details: result.error.message,
      });
    }
  }, [
    isDeviceAuthorized,
    loadGallery,
    recordingStatus.isRecording,
    refreshRecordingStatus,
    selectedSerial,
  ]);

  const handleDeleteItem = useCallback(
    async (target: MediaCaptureItem) => {
      setIsDeleting(true);
      const result = await capturesIpcService.deleteCapture(target.id);
      setIsDeleting(false);
      setDeleteConfirmTarget(null);
      if (previewItem?.id === target.id) {
        setPreviewItem(null);
      }
      if (result.ok) {
        setItems((prev) => prev.filter((item) => item.id !== target.id));
        setBannerNotice({
          kind: "info",
          title: "Elemento eliminado de la galería local",
          details: target.fileName,
        });
      } else {
        setBannerNotice({
          kind: "error",
          title: "Error al eliminar el archivo",
          details: result.error.message,
        });
      }
    },
    [previewItem?.id],
  );

  const handleOpenInSystem = useCallback(async (id: string) => {
    const result = await capturesIpcService.openCapture(id);
    if (!result.ok) {
      setBannerNotice({
        kind: "error",
        title: "Error al abrir el archivo en el sistema",
        details: result.error.message,
      });
    }
  }, []);

  const handleRevealInFolder = useCallback(async (id: string) => {
    const result = await capturesIpcService.revealCapture(id);
    if (!result.ok) {
      setBannerNotice({
        kind: "error",
        title: "Error al ubicar el archivo en el explorador",
        details: result.error.message,
      });
    }
  }, []);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter = filter === "all" || item.kind === filter;
      const matchesQuery =
        query.length === 0 ||
        item.fileName.toLowerCase().includes(query) ||
        item.createdAt.toLowerCase().includes(query);
      return matchesFilter && matchesQuery;
    });
  }, [items, filter, searchQuery]);

  return {
    items,
    filteredItems,
    isLoading,
    errorMsg,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    isTakingScreenshot,
    recordingStatus,
    isTogglingRecording,
    previewItem,
    setPreviewItem,
    deleteConfirmTarget,
    setDeleteConfirmTarget,
    isDeleting,
    bannerNotice,
    setBannerNotice,
    loadGallery,
    handleTakeScreenshot,
    handleToggleRecording,
    handleDeleteItem,
    handleOpenInSystem,
    handleRevealInFolder,
  };
}
