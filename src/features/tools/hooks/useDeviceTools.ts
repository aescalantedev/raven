import { useCallback, useEffect, useState } from "react";
import type {
  JunkCleanResult,
  MediaRescueScanResult,
  SystemDiagnosticsSnapshot,
  ToolActionResult,
} from "../../../services/ipc/contracts";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";

export interface ToolsNotification {
  type: "success" | "error" | "info";
  text: string;
}

interface UseDeviceToolsOptions {
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
}

export function useDeviceTools({
  selectedSerial,
  isDeviceAuthorized,
}: UseDeviceToolsOptions) {
  const [diagnostics, setDiagnostics] =
    useState<SystemDiagnosticsSnapshot | null>(null);
  const [isLoadingDiagnostics, setIsLoadingDiagnostics] =
    useState<boolean>(false);

  const [isScanningMedia, setIsScanningMedia] = useState<boolean>(false);
  const [mediaRescueResult, setMediaRescueResult] =
    useState<MediaRescueScanResult | null>(null);

  const [isOptimizingRam, setIsOptimizingRam] = useState<boolean>(false);
  const [ramResult, setRamResult] = useState<ToolActionResult | null>(null);

  const [isCleaningJunk, setIsCleaningJunk] = useState<boolean>(false);
  const [junkResult, setJunkResult] = useState<JunkCleanResult | null>(null);

  const [notification, setNotification] = useState<ToolsNotification | null>(
    null,
  );

  const showNotification = useCallback(
    (type: "success" | "error" | "info", text: string) => {
      setNotification({ type, text });
      setTimeout(() => {
        setNotification((curr) => (curr?.text === text ? null : curr));
      }, 4500);
    },
    [],
  );

  const fetchDiagnostics = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsLoadingDiagnostics(true);
    try {
      const result =
        await diagnosticsIpcService.getDeviceDiagnostics(selectedSerial);
      if (result.ok) {
        setDiagnostics(result.data);
      }
    } finally {
      setIsLoadingDiagnostics(false);
    }
  }, [isDeviceAuthorized, selectedSerial]);

  useEffect(() => {
    if (selectedSerial && isDeviceAuthorized) {
      void fetchDiagnostics();
    } else {
      setDiagnostics(null);
      setMediaRescueResult(null);
      setRamResult(null);
      setJunkResult(null);
    }
  }, [fetchDiagnostics, isDeviceAuthorized, selectedSerial]);

  const handleScanMedia = useCallback(async () => {
    if (!selectedSerial) {
      showNotification("error", "No hay dispositivo seleccionado.");
      return;
    }
    setIsScanningMedia(true);
    try {
      const result = await toolsIpcService.scanMediaRescue(selectedSerial);
      if (result.ok) {
        setMediaRescueResult(result.data);
        showNotification(
          "success",
          `Escaneo finalizado: ${result.data.photoCount} fotos y ${result.data.videoCount} videos detectados.`,
        );
      } else {
        showNotification("error", result.error.message);
      }
    } finally {
      setIsScanningMedia(false);
    }
  }, [selectedSerial, showNotification]);

  const handleOptimizeRam = useCallback(async () => {
    if (!selectedSerial) {
      showNotification("error", "No hay dispositivo seleccionado.");
      return;
    }
    setIsOptimizingRam(true);
    try {
      const result = await toolsIpcService.optimizeMemory(selectedSerial);
      if (result.ok) {
        setRamResult(result.data);
        showNotification("success", result.data.message);
        void fetchDiagnostics();
      } else {
        showNotification("error", result.error.message);
      }
    } finally {
      setIsOptimizingRam(false);
    }
  }, [fetchDiagnostics, selectedSerial, showNotification]);

  const handleCleanJunk = useCallback(async () => {
    if (!selectedSerial) {
      showNotification("error", "No hay dispositivo seleccionado.");
      return;
    }
    setIsCleaningJunk(true);
    try {
      const result = await toolsIpcService.cleanJunkFiles(selectedSerial);
      if (result.ok) {
        setJunkResult(result.data);
        showNotification("success", result.data.message);
        void fetchDiagnostics();
      } else {
        showNotification("error", result.error.message);
      }
    } finally {
      setIsCleaningJunk(false);
    }
  }, [fetchDiagnostics, selectedSerial, showNotification]);

  return {
    diagnostics,
    isLoadingDiagnostics,
    isScanningMedia,
    mediaRescueResult,
    isOptimizingRam,
    ramResult,
    isCleaningJunk,
    junkResult,
    notification,
    setNotification,
    fetchDiagnostics,
    handleScanMedia,
    handleOptimizeRam,
    handleCleanJunk,
  };
}
