import { useCallback, useEffect, useRef, useState } from "react";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import type {
  DeviceRebootMode,
  LogcatDumpResult,
  SettingsTarget,
} from "../../../services/ipc/contracts";
import { deviceService } from "../../../services/ipc/deviceService";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import { listenIpcEvent } from "../../../services/ipc/tauriClient";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";
import type {
  HardwareControlActionId,
  ScreenMirrorConfig,
} from "../models/scrcpy.model";
import { mapHardwareButtonToKeycode } from "../utils/androidKeyMap";
import { useScrcpyInputControls } from "./useScrcpyInputControls";
import { useWebCodecsDecoder } from "./useWebCodecsDecoder";

interface UseScreenControlOptions {
  initialConfig: ScreenMirrorConfig;
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
}

export function useScreenControl({
  initialConfig,
  selectedSerial,
  isDeviceAuthorized,
}: UseScreenControlOptions) {
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const hasAutoStartedRef = useRef<boolean>(false);

  const decoder = useWebCodecsDecoder({
    selectedSerial,
    isDeviceAuthorized,
    initialResolution: initialConfig.resolution,
    initialQuality: initialConfig.quality,
  });

  const inputControls = useScrcpyInputControls({
    sessionState: decoder.sessionState,
  });

  const [borderlessMode, setBorderlessMode] = useState<boolean>(false);
  const [activeHardwareBtn, setActiveHardwareBtn] =
    useState<HardwareControlActionId | null>(null);
  const [isHardwareCollapsed, setIsHardwareCollapsed] = useState<boolean>(false);
  const [isTakingScreenshot, setIsTakingScreenshot] = useState<boolean>(false);
  const [screenshotSuccess, setScreenshotSuccess] = useState<boolean>(false);
  const [isPipActive, setIsPipActive] = useState<boolean>(false);
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);

  const [pendingReboot, setPendingReboot] = useState<DeviceRebootMode | null>(
    null,
  );
  const [isRebooting, setIsRebooting] = useState<boolean>(false);
  const [isLogcatOpen, setIsLogcatOpen] = useState<boolean>(false);
  const [logcatResult, setLogcatResult] = useState<LogcatDumpResult | null>(
    null,
  );
  const [isLogcatLoading, setIsLogcatLoading] = useState<boolean>(false);
  const [logcatLines, setLogcatLines] = useState<number>(250);

  const canUseControls = Boolean(selectedSerial && isDeviceAuthorized);

  const showQuickFeedback = useCallback((msg: string) => {
    setQuickFeedback(msg);
    setTimeout(() => setQuickFeedback(null), 3000);
  }, []);

  useEffect(() => {
    hasAutoStartedRef.current = false;
  }, [selectedSerial]);

  useEffect(() => {
    if (
      selectedSerial &&
      isDeviceAuthorized &&
      decoder.sessionState === "idle" &&
      !isPipActive &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      void decoder.startStreaming();
    }
  }, [
    selectedSerial,
    isDeviceAuthorized,
    decoder.sessionState,
    isPipActive,
    decoder.startStreaming,
  ]);

  useEffect(() => {
    let unlistenOpened: (() => void) | undefined;
    let unlistenClosed: (() => void) | undefined;

    async function setupPipListeners() {
      unlistenOpened = await listenIpcEvent("pip-window-opened", () => {
        setIsPipActive(true);
        void decoder.stopStreaming();
      });

      unlistenClosed = await listenIpcEvent("pip-window-closed", () => {
        setIsPipActive(false);
        window.setTimeout(() => {
          if (selectedSerial && isDeviceAuthorized) {
            void decoder.startStreaming();
          }
        }, 200);
      });
    }

    void setupPipListeners();

    return () => {
      unlistenOpened?.();
      unlistenClosed?.();
    };
  }, [
    isDeviceAuthorized,
    selectedSerial,
    decoder.startStreaming,
    decoder.stopStreaming,
  ]);

  const handleOpenSetting = useCallback(
    async (target: SettingsTarget) => {
      if (!selectedSerial) return;
      const result = await toolsIpcService.openSettings(target, selectedSerial);
      if (result.ok) showQuickFeedback(result.data.message);
    },
    [selectedSerial, showQuickFeedback],
  );

  const handleToggleScreenLock = useCallback(async () => {
    if (!selectedSerial) return;
    const result = await toolsIpcService.toggleScreenLock(selectedSerial);
    if (result.ok) showQuickFeedback(result.data.message);
  }, [selectedSerial, showQuickFeedback]);

  const handleConfirmReboot = useCallback(async () => {
    if (!pendingReboot || !selectedSerial) return;
    setIsRebooting(true);
    try {
      const result = await toolsIpcService.rebootDevice(
        pendingReboot,
        selectedSerial,
      );
      if (result.ok) showQuickFeedback(result.data.message);
    } finally {
      setIsRebooting(false);
      setPendingReboot(null);
    }
  }, [pendingReboot, selectedSerial, showQuickFeedback]);

  const handleFetchLogcat = useCallback(async () => {
    if (!selectedSerial) return;
    setIsLogcatLoading(true);
    try {
      const result = await toolsIpcService.getLogcat(
        logcatLines,
        selectedSerial,
      );
      if (result.ok) setLogcatResult(result.data);
    } finally {
      setIsLogcatLoading(false);
    }
  }, [logcatLines, selectedSerial]);

  const handleHardwareButtonClick = useCallback(
    async (id: HardwareControlActionId) => {
      if (!canUseControls) return;

      setActiveHardwareBtn(id);
      window.setTimeout(() => {
        setActiveHardwareBtn((current) => (current === id ? null : current));
      }, 220);

      const keycode = mapHardwareButtonToKeycode(id);
      const result = await deviceService.sendKeyevent(keycode, selectedSerial);
      if (!result.ok && decoder.sessionState === "streaming") {
        if (id === "back") {
          void scrcpyIpcService.sendControl({ type: "back_or_screen_on" });
        } else {
          void scrcpyIpcService.sendControl({
            type: "android_button",
            keycode,
          });
        }
      }
    },
    [canUseControls, decoder.sessionState, selectedSerial],
  );

  const handleQuickScreenshot = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsTakingScreenshot(true);
    setScreenshotSuccess(false);
    try {
      const result = await capturesIpcService.takeScreenshot(selectedSerial);
      if (result.ok) {
        setScreenshotSuccess(true);
        showQuickFeedback("Captura guardada en Galería");
        setTimeout(() => setScreenshotSuccess(false), 3000);
      }
    } finally {
      setIsTakingScreenshot(false);
    }
  }, [isDeviceAuthorized, selectedSerial, showQuickFeedback]);

  const handleFullscreenToggle = useCallback(() => {
    const element = viewportContainerRef.current;
    if (!element) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void element.requestFullscreen();
    }
  }, []);

  const handleOpenPip = useCallback(async () => {
    if (!selectedSerial) return;
    const result = await scrcpyIpcService.openPipWindow(
      selectedSerial,
      decoder.isLandscape,
    );
    if (result.ok) showQuickFeedback("Ventana PiP abierta");
  }, [decoder.isLandscape, selectedSerial, showQuickFeedback]);

  return {
    viewportContainerRef,
    decoder,
    inputControls,
    borderlessMode,
    setBorderlessMode,
    activeHardwareBtn,
    isHardwareCollapsed,
    setIsHardwareCollapsed,
    isTakingScreenshot,
    screenshotSuccess,
    isPipActive,
    quickFeedback,
    pendingReboot,
    setPendingReboot,
    isRebooting,
    isLogcatOpen,
    setIsLogcatOpen,
    logcatResult,
    isLogcatLoading,
    logcatLines,
    setLogcatLines,
    canUseControls,
    handleOpenSetting,
    handleToggleScreenLock,
    handleConfirmReboot,
    handleFetchLogcat,
    handleHardwareButtonClick,
    handleQuickScreenshot,
    handleFullscreenToggle,
    handleOpenPip,
  };
}
