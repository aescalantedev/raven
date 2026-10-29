import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Battery,
  Bell,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code,
  Download,
  FileText,
  Folder,
  Home,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Menu,
  MessageSquare,
  Monitor,
  Music,
  Paintbrush,
  Phone,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sliders,
  Square,
  Trash2,
  Tv,
  Volume1,
  Volume2,
  Wifi,
  X,
} from "lucide-react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
  WheelEvent as ReactWheelEvent,
} from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import phoneWallpaper from "../../../assets/phone-wallpaper.png";
import { BrandAppIcon } from "../../../core/components/BrandAppIcon";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import type {
  DeviceRebootMode,
  DisplayDiagnostics,
  LogcatDumpResult,
  ScrcpySessionConfig,
  ScrcpySessionSnapshot,
  ScrcpySessionState,
  ScrcpyVideoFramePacket,
  SettingsTarget,
} from "../../../services/ipc/contracts";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import { deviceService } from "../../../services/ipc/deviceService";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";
import type {
  HardwareControlActionId,
  HardwareControlButton,
  ResolutionPreset,
  ScreenMirrorConfig,
  StreamQualityPreset,
} from "../models/scrcpy.model";
import {
  mapHardwareButtonToKeycode,
  mapKeyboardEventToKeycode,
} from "../utils/androidKeyMap";

interface ScreenControlPanelProps {
  initialConfig: ScreenMirrorConfig;
  hardwareButtons: HardwareControlButton[];
  selectedSerial?: string | null;
  isDeviceAuthorized?: boolean;
  expandedMode?: boolean;
  onRequestExpand?: () => void;
}

const RESOLUTIONS: ResolutionPreset[] = [
  "Nativa (100% Original)",
  "1440 x 3200 (QHD+)",
  "1080 x 2400 (FHD+)",
  "720 x 1600 (HD)",
];
const QUALITIES: StreamQualityPreset[] = [
  "Calidad: Alta",
  "Calidad: Media",
  "Calidad: Baja",
];

function buildSessionConfig(
  resolution: ResolutionPreset,
  quality: StreamQualityPreset,
): ScrcpySessionConfig {
  const maxSize =
    resolution === "Nativa (100% Original)"
      ? 0
      : resolution === "1440 x 3200 (QHD+)"
        ? 2772
        : resolution === "1080 x 2400 (FHD+)"
          ? 1440
          : 1280;

  const videoBitRate =
    quality === "Calidad: Baja"
      ? 6_000_000
      : quality === "Calidad: Media"
        ? 12_000_000
        : 20_000_000;

  return {
    maxSize,
    videoBitRate,
    maxFps: 60,
  };
}

function renderHardwareIcon(id: HardwareControlActionId): ReactNode {
  const cls = "w-3.5 h-3.5 text-raven-text/90";
  switch (id) {
    case "volume-up":
      return <Volume2 className={cls} />;
    case "volume-down":
      return <Volume1 className={cls} />;
    case "power":
      return <Power className={cls} />;
    case "home":
      return <Home className={cls} />;
    case "back":
      return <ArrowLeft className={cls} />;
    case "menu":
      return <Menu className={cls} />;
  }
}

export function ScreenControlPanel({
  initialConfig,
  hardwareButtons,
  selectedSerial = null,
  isDeviceAuthorized = false,
  expandedMode = false,
  onRequestExpand,
}: ScreenControlPanelProps) {
  const [resolution, setResolution] = useState<ResolutionPreset>(
    initialConfig.resolution,
  );
  const [quality, setQuality] = useState<StreamQualityPreset>(
    initialConfig.quality,
  );
  const [sessionState, setSessionState] = useState<ScrcpySessionState>("idle");
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number;
    height: number;
  }>({
    width: 1280,
    height: 2772,
  });
  const [deviceDisplayMetrics, setDeviceDisplayMetrics] =
    useState<DisplayDiagnostics | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fpsCount, setFpsCount] = useState<number>(0);
  const [hasFirstFrame, setHasFirstFrame] = useState<boolean>(false);
  const [activeHardwareBtn, setActiveHardwareBtn] =
    useState<HardwareControlActionId | null>(null);
  const [isHardwareCollapsed, setIsHardwareCollapsed] =
    useState<boolean>(false);
  const [isTakingScreenshot, setIsTakingScreenshot] = useState<boolean>(false);
  const [screenshotSuccess, setScreenshotSuccess] = useState<boolean>(false);

  // View mode state (optimal bezel vs full borderless space-filling)
  const [borderlessMode, setBorderlessMode] = useState<boolean>(false);

  // Quick Tools & Menus
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState<boolean>(false);
  const [isPowerMenuOpen, setIsPowerMenuOpen] = useState<boolean>(false);
  const [isLogcatOpen, setIsLogcatOpen] = useState<boolean>(false);
  const [pendingReboot, setPendingReboot] = useState<DeviceRebootMode | null>(null);
  const [isRebooting, setIsRebooting] = useState<boolean>(false);
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);

  // Logcat modal state
  const [logcatResult, setLogcatResult] = useState<LogcatDumpResult | null>(null);
  const [isLogcatLoading, setIsLogcatLoading] = useState<boolean>(false);
  const [logcatSearch, setLogcatSearch] = useState<string>("");
  const [logcatLines, setLogcatLines] = useState<number>(250);

  const showQuickFeedback = (msg: string) => {
    setQuickFeedback(msg);
    setTimeout(() => setQuickFeedback(null), 3000);
  };

  useEffect(() => {
    let isCancelled = false;
    async function fetchDisplayMetrics() {
      if (!selectedSerial || !isDeviceAuthorized) {
        setDeviceDisplayMetrics(null);
        return;
      }
      try {
        const res = await diagnosticsIpcService.getDeviceDiagnostics(selectedSerial);
        if (!isCancelled && res.ok && res.data.display) {
          const disp = res.data.display;
          setDeviceDisplayMetrics(disp);
          if (sessionState === "idle" && disp.physicalWidth > 0 && disp.physicalHeight > 0) {
            setVideoDimensions({
              width: disp.physicalWidth,
              height: disp.physicalHeight,
            });
          }
        }
      } catch {
        // Ignored
      }
    }
    void fetchDisplayMetrics();
    return () => {
      isCancelled = true;
    };
  }, [selectedSerial, isDeviceAuthorized, sessionState]);

  const handleOpenSetting = async (target: SettingsTarget) => {
    setIsSettingsMenuOpen(false);
    if (!selectedSerial) return;
    const res = await toolsIpcService.openSettings(target, selectedSerial);
    if (res.ok) {
      showQuickFeedback(res.data.message);
    }
  };

  const handleToggleScreenLock = async () => {
    setIsPowerMenuOpen(false);
    if (!selectedSerial) return;
    const res = await toolsIpcService.toggleScreenLock(selectedSerial);
    if (res.ok) {
      showQuickFeedback(res.data.message);
    }
  };

  const handleConfirmReboot = async () => {
    if (!pendingReboot || !selectedSerial) return;
    setIsRebooting(true);
    try {
      const res = await toolsIpcService.rebootDevice(pendingReboot, selectedSerial);
      if (res.ok) {
        showQuickFeedback(res.data.message);
      }
    } finally {
      setIsRebooting(false);
      setPendingReboot(null);
    }
  };

  const handleFetchLogcat = async () => {
    if (!selectedSerial) return;
    setIsLogcatLoading(true);
    try {
      const res = await toolsIpcService.getLogcat(logcatLines, selectedSerial);
      if (res.ok) {
        setLogcatResult(res.data);
      }
    } finally {
      setIsLogcatLoading(false);
    }
  };

  const handleDownloadLogcat = () => {
    if (!logcatResult) return;
    const blob = new Blob([logcatResult.lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `logcat_${selectedSerial || "device"}_${Date.now()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleQuickScreenshot = async () => {
    if (!selectedSerial || !isDeviceAuthorized || isTakingScreenshot) return;
    setIsTakingScreenshot(true);
    const res = await capturesIpcService.takeScreenshot(selectedSerial);
    setIsTakingScreenshot(false);
    if (res.ok) {
      setScreenshotSuccess(true);
      setTimeout(() => setScreenshotSuccess(false), 2000);
    }
  };

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const decoderRef = useRef<VideoDecoder | null>(null);
  const configuredCodecRef = useRef<string | null>(null);
  const codecHintRef = useRef<string>("avc1.64001f");
  const isPointerDownRef = useRef<boolean>(false);
  const lastMoveSentAtRef = useRef<number>(0);
  const frameCounterRef = useRef<number>(0);

  // Measure live rendered FPS while streaming
  useEffect(() => {
    if (sessionState !== "streaming") {
      setFpsCount(0);
      frameCounterRef.current = 0;
      return;
    }
    const interval = window.setInterval(() => {
      setFpsCount(frameCounterRef.current);
      frameCounterRef.current = 0;
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sessionState]);

  const destroyDecoder = useCallback(() => {
    if (decoderRef.current) {
      try {
        if (decoderRef.current.state !== "closed") {
          decoderRef.current.close();
        }
      } catch {
        // Ignore close errors
      }
      decoderRef.current = null;
    }
    configuredCodecRef.current = null;
  }, []);

  const ensureDecoder = useCallback(
    (codecString: string, width: number, height: number): VideoDecoder | null => {
      if (typeof VideoDecoder === "undefined") {
        setErrorMessage(
          "Este entorno WebView2 no dispone de aceleración WebCodecs (VideoDecoder).",
        );
        return null;
      }

      const configKey = `${codecString}:${width}x${height}`;
      if (
        decoderRef.current &&
        decoderRef.current.state === "configured" &&
        configuredCodecRef.current === configKey
      ) {
        return decoderRef.current;
      }

      destroyDecoder();

      try {
        const decoder = new VideoDecoder({
          output: (videoFrame: VideoFrame) => {
            try {
              const canvas = canvasRef.current;
              if (canvas) {
                const fw = videoFrame.displayWidth || videoFrame.codedWidth;
                const fh = videoFrame.displayHeight || videoFrame.codedHeight;
                if (fw > 0 && fh > 0 && (canvas.width !== fw || canvas.height !== fh)) {
                  canvas.width = fw;
                  canvas.height = fh;
                  setVideoDimensions({ width: fw, height: fh });
                }
                const ctx = canvas.getContext("2d", { alpha: false });
                if (ctx) {
                  ctx.drawImage(videoFrame, 0, 0, canvas.width, canvas.height);
                  frameCounterRef.current += 1;
                  setHasFirstFrame(true);
                }
              }
            } finally {
              videoFrame.close();
            }
          },
          error: (err: DOMException) => {
            setErrorMessage(`Error en decodificador H.264: ${err.message}`);
          },
        });

        decoder.configure({
          codec: codecString,
          optimizeForLatency: true,
        });

        decoderRef.current = decoder;
        configuredCodecRef.current = configKey;
        return decoder;
      } catch {
        // Fallback to baseline/high level 4.0 if specific profile string wasn't accepted
        try {
          const fallbackDecoder = new VideoDecoder({
            output: (videoFrame: VideoFrame) => {
              try {
                const canvas = canvasRef.current;
                if (canvas) {
                  const fw = videoFrame.displayWidth || videoFrame.codedWidth;
                  const fh = videoFrame.displayHeight || videoFrame.codedHeight;
                  if (fw > 0 && fh > 0 && (canvas.width !== fw || canvas.height !== fh)) {
                    canvas.width = fw;
                    canvas.height = fh;
                  }
                  const ctx = canvas.getContext("2d", { alpha: false });
                  if (ctx) {
                    ctx.drawImage(videoFrame, 0, 0, canvas.width, canvas.height);
                    frameCounterRef.current += 1;
                    setHasFirstFrame(true);
                  }
                }
              } finally {
                videoFrame.close();
              }
            },
            error: () => {},
          });
          fallbackDecoder.configure({
            codec: "avc1.640028",
            optimizeForLatency: true,
          });
          decoderRef.current = fallbackDecoder;
          configuredCodecRef.current = configKey;
          return fallbackDecoder;
        } catch (fallbackErr) {
          setErrorMessage(
            `No se pudo configurar el decodificador H.264 (${String(fallbackErr)}).`,
          );
          return null;
        }
      }
    },
    [destroyDecoder],
  );

  const handleStatusSnapshot = useCallback(
    (snap: ScrcpySessionSnapshot) => {
      setSessionState(snap.state);
      if (snap.codecString) {
        codecHintRef.current = snap.codecString;
      }
      if (snap.width > 0 && snap.height > 0) {
        setVideoDimensions({ width: snap.width, height: snap.height });
      }
      if (snap.errorMessage) {
        setErrorMessage(snap.errorMessage);
      } else if (snap.state === "streaming") {
        setErrorMessage(null);
      }
      if (snap.state === "idle" || snap.state === "error") {
        setHasFirstFrame(false);
      }
    },
    [],
  );

  const handleVideoFrame = useCallback(
    (frame: ScrcpyVideoFramePacket) => {
      const targetW = frame.width || videoDimensions.width || 1080;
      const targetH = frame.height || videoDimensions.height || 2400;
      const decoder = ensureDecoder(codecHintRef.current, targetW, targetH);
      if (!decoder || decoder.state !== "configured") {
        return;
      }

      // Backpressure control: drop delta frames if queue builds up
      if (decoder.decodeQueueSize > 8 && !frame.isKeyFrame) {
        return;
      }

      try {
        const chunk = new EncodedVideoChunk({
          type: frame.isKeyFrame ? "key" : "delta",
          timestamp: frame.ptsUs,
          data: frame.annexBData,
        });
        decoder.decode(chunk);
      } catch {
        // Request a fresh IDR keyframe if decoder lost sync
        void scrcpyIpcService.sendControl({ type: "reset_video" });
      }
    },
    [ensureDecoder, videoDimensions.height, videoDimensions.width],
  );

  const handleStartStreaming = useCallback(
    async (overrideRes?: ResolutionPreset, overrideQual?: StreamQualityPreset) => {
      if (!selectedSerial || !isDeviceAuthorized) {
        setErrorMessage(
          "Conecta y autoriza un dispositivo Android para iniciar la transmisión.",
        );
        return;
      }

      setErrorMessage(null);
      setHasFirstFrame(false);
      setSessionState("starting");
      destroyDecoder();

      const cfg = buildSessionConfig(
        overrideRes ?? resolution,
        overrideQual ?? quality,
      );

      const res = await scrcpyIpcService.startSession(selectedSerial, cfg, {
        onStatus: handleStatusSnapshot,
        onVideoFrame: handleVideoFrame,
      });

      if (!res.ok) {
        setSessionState("error");
        setErrorMessage(res.error.message);
      } else {
        handleStatusSnapshot(res.data);
      }
    },
    [
      destroyDecoder,
      handleStatusSnapshot,
      handleVideoFrame,
      isDeviceAuthorized,
      quality,
      resolution,
      selectedSerial,
    ],
  );

  const handleStopStreaming = useCallback(async () => {
    setSessionState("stopping");
    destroyDecoder();
    setHasFirstFrame(false);
    const res = await scrcpyIpcService.stopSession();
    if (res.ok) {
      setSessionState(res.data.state);
    } else {
      setSessionState("idle");
    }
  }, [destroyDecoder]);

  // Stop session on unmount or when selected device disconnects
  useEffect(() => {
    if (!selectedSerial && sessionState !== "idle") {
      void handleStopStreaming();
    }
  }, [handleStopStreaming, selectedSerial, sessionState]);

  useEffect(() => {
    return () => {
      destroyDecoder();
      void scrcpyIpcService.stopSession();
    };
  }, [destroyDecoder]);

  // Pointer & Touch input handlers on the video viewport
  const sendPointerEvent = useCallback(
    (
      action: "down" | "up" | "move",
      e: ReactPointerEvent<HTMLCanvasElement>,
    ) => {
      if (sessionState !== "streaming") return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      void scrcpyIpcService.sendControl({
        type: "pointer",
        action,
        pointer_x: pointerX,
        pointer_y: pointerY,
        container_width: rect.width,
        container_height: rect.height,
        pressure: action === "up" ? 0.0 : e.pressure > 0 ? e.pressure : 1.0,
        buttons: e.buttons || 1,
      });
    },
    [sessionState],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    sendPointerEvent("down", e);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current || sessionState !== "streaming") return;
    const now = performance.now();
    if (now - lastMoveSentAtRef.current < 12) {
      return;
    }
    lastMoveSentAtRef.current = now;
    sendPointerEvent("move", e);
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    sendPointerEvent("up", e);
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;
    const deltaX = Math.max(-1, Math.min(1, -e.deltaX / 120));
    const deltaY = Math.max(-1, Math.min(1, -e.deltaY / 120));

    void scrcpyIpcService.sendControl({
      type: "wheel",
      pointer_x: pointerX,
      pointer_y: pointerY,
      container_width: rect.width,
      container_height: rect.height,
      delta_x: deltaX,
      delta_y: deltaY,
    });
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;

    const mapped = mapKeyboardEventToKeycode(e.nativeEvent);
    if (mapped) {
      e.preventDefault();
      void scrcpyIpcService.sendControl({
        type: "keycode",
        action: "down",
        keycode: mapped.keycode,
        meta_state: mapped.metaState,
      });
      return;
    }

    if (
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      void scrcpyIpcService.sendControl({
        type: "text",
        text: e.key,
      });
    }
  };

  const handleKeyUp = (e: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;
    const mapped = mapKeyboardEventToKeycode(e.nativeEvent);
    if (mapped) {
      e.preventDefault();
      void scrcpyIpcService.sendControl({
        type: "keycode",
        action: "up",
        keycode: mapped.keycode,
        meta_state: mapped.metaState,
      });
    }
  };

  const canUseAdbControls = Boolean(selectedSerial && isDeviceAuthorized);

  const handleHardwareButtonClick = async (id: HardwareControlActionId) => {
    if (!canUseAdbControls) {
      setErrorMessage(
        "Conecta y autoriza un dispositivo Android para usar los botones físicos.",
      );
      return;
    }

    setActiveHardwareBtn(id);
    window.setTimeout(() => {
      setActiveHardwareBtn((current) => (current === id ? null : current));
    }, 220);

    const keycode = mapHardwareButtonToKeycode(id);
    const res = await deviceService.sendKeyevent(keycode, selectedSerial);
    if (!res.ok) {
      // Fallback to scrcpy control channel if streaming
      if (sessionState === "streaming") {
        if (id === "back") {
          void scrcpyIpcService.sendControl({ type: "back_or_screen_on" });
        } else {
          void scrcpyIpcService.sendControl({
            type: "android_button",
            keycode,
          });
        }
      } else {
        setErrorMessage(res.error.message);
      }
    }
  };

  const handleExpandNotifications = async () => {
    if (!canUseAdbControls) return;
    if (sessionState === "streaming") {
      void scrcpyIpcService.sendControl({ type: "expand_notifications" });
    }
    await deviceService.executeSystemAction(
      "expand_notifications",
      selectedSerial,
    );
  };

  const handleFullscreenToggle = () => {
    if (onRequestExpand && !expandedMode) {
      onRequestExpand();
      return;
    }
    const el = viewportContainerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      void el.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  };

  const isActiveOrConnecting =
    sessionState === "starting" ||
    sessionState === "connecting" ||
    sessionState === "streaming";

  const isLandscape = videoDimensions.width > videoDimensions.height;

  const statusBadgeNode = (() => {
    switch (sessionState) {
      case "streaming":
        return (
          <StatusBadge
            label={fpsCount > 0 ? `En vivo · ${fpsCount} FPS` : "En vivo"}
            variant="success"
            size="xs"
          />
        );
      case "starting":
      case "connecting":
        return <StatusBadge label="Conectando..." variant="warning" size="xs" />;
      case "stopping":
        return <StatusBadge label="Deteniendo..." variant="neutral" size="xs" />;
      case "error":
        return <StatusBadge label="Error de sesión" variant="error" size="xs" />;
      case "idle":
      default:
        return (
          <StatusBadge
            label={isDeviceAuthorized ? "Listo" : "En espera"}
            variant={isDeviceAuthorized ? "success" : "neutral"}
            size="xs"
          />
        );
    }
  })();

  return (
    <PanelCard
      title="Control de pantalla"
      icon={<Tv className="w-4 h-4" />}
      headerRight={statusBadgeNode}
      className="h-full min-h-0"
      bodyClassName="flex flex-col justify-between min-h-0 gap-2.5"
    >
      {/* Top stream toolbar */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-raven-border/80 shrink-0 flex-wrap">
        <div className="flex items-center gap-1.5">
          {isActiveOrConnecting ? (
            <button
              type="button"
              onClick={() => void handleStopStreaming()}
              title="Detener transmisión scrcpy-server"
              className="h-7 px-2.5 rounded-md bg-raven-danger/15 hover:bg-raven-danger/25 border border-raven-danger/40 text-raven-danger flex items-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Detener</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleStartStreaming()}
              disabled={!selectedSerial || !isDeviceAuthorized}
              title={
                selectedSerial && isDeviceAuthorized
                  ? "Iniciar transmisión en vivo (scrcpy-server v5.0.1)"
                  : "Conecta y autoriza un dispositivo para transmitir"
              }
              className="h-7 px-2.5 rounded-md bg-raven-accent hover:bg-raven-accent-hover disabled:opacity-45 disabled:pointer-events-none text-white flex items-center gap-1.5 text-[11px] font-medium transition-colors shadow-sm"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Transmitir</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleFullscreenToggle}
            title="Expandir vista de pantalla"
            className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              void scrcpyIpcService.sendControl({ type: "rotate_device" })
            }
            disabled={sessionState !== "streaming"}
            title="Rotar orientación del dispositivo"
            className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleExpandNotifications()}
            disabled={!canUseAdbControls}
            title="Abrir panel de notificaciones en Android (ADB)"
            className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
          >
            <Bell className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              void scrcpyIpcService.sendControl({ type: "reset_video" })
            }
            disabled={sessionState !== "streaming"}
            title="Sincronizar fotograma clave de vídeo"
            className="w-7 h-7 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <div className="h-4 w-[1px] bg-raven-border/80 mx-1" />

          {/* Settings Menu Quick Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsSettingsMenuOpen((prev) => !prev);
                setIsPowerMenuOpen(false);
              }}
              disabled={!canUseAdbControls}
              title="Abrir ajustes del sistema en el dispositivo"
              className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-muted hover:text-raven-text transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Ajustes</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {isSettingsMenuOpen && (
              <div className="absolute left-0 top-8 z-50 w-52 rounded-xl bg-[#17171E] border border-raven-border p-1.5 shadow-2xl space-y-1 text-xs">
                <div className="px-2 py-1 text-[10px] uppercase font-semibold tracking-wider text-raven-muted border-b border-raven-border/60">
                  Lanzar en dispositivo
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenSetting("developer")}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Code className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Opciones de Desarrollador</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenSetting("general")}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Ajustes Generales</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenSetting("display")}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Monitor className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Pantalla y Brillo</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenSetting("apps")}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Lista de Aplicaciones</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenSetting("battery")}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Battery className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Uso de Batería</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenSetting("wifi")}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Wifi className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Ajustes de Wi-Fi</span>
                </button>
              </div>
            )}
          </div>

          {/* Power Menu Quick Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsPowerMenuOpen((prev) => !prev);
                setIsSettingsMenuOpen(false);
              }}
              disabled={!canUseAdbControls}
              title="Control de energía y reinicio"
              className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-muted hover:text-raven-text transition-colors"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Energía</span>
              <ChevronDown className="w-2.5 h-2.5" />
            </button>

            {isPowerMenuOpen && (
              <div className="absolute left-0 top-8 z-50 w-52 rounded-xl bg-[#17171E] border border-raven-border p-1.5 shadow-2xl space-y-1 text-xs">
                <div className="px-2 py-1 text-[10px] uppercase font-semibold tracking-wider text-raven-muted border-b border-raven-border/60">
                  Energía del terminal
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleScreenLock()}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 text-raven-accent" />
                  <span>Bloquear / Desbloquear</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPowerMenuOpen(false);
                    setPendingReboot("normal");
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#D9B37A]" />
                  <span>Reinicio Normal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPowerMenuOpen(false);
                    setPendingReboot("recovery");
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#F5AE60]" />
                  <span>Reinicio en Recovery</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPowerMenuOpen(false);
                    setPendingReboot("bootloader");
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-raven-elevated text-raven-text flex items-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#F87171]" />
                  <span>Reinicio en Bootloader</span>
                </button>
              </div>
            )}
          </div>

          {/* Quick Logcat Modal Launcher */}
          <button
            type="button"
            onClick={() => {
              setIsLogcatOpen(true);
              void handleFetchLogcat();
            }}
            disabled={!canUseAdbControls}
            title="Abrir inspector de registros Logcat"
            className="h-7 px-2 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 disabled:opacity-40 flex items-center gap-1.5 text-[11px] text-raven-muted hover:text-raven-text transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Logcat</span>
          </button>

          {/* Borderless View Mode Toggle */}
          <button
            type="button"
            onClick={() => setBorderlessMode((prev) => !prev)}
            title={borderlessMode ? "Mostrar con marco de smartphone" : "Maximizar área de pantalla (sin marcos)"}
            className={`h-7 px-2 rounded-md border flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
              borderlessMode
                ? "bg-raven-accent/20 border-raven-accent text-raven-accent"
                : "bg-raven-elevated border-raven-border text-raven-muted hover:text-raven-text"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{borderlessMode ? "Sin marcos" : "Chasis"}</span>
          </button>

          {quickFeedback && (
            <span className="text-[11px] text-raven-accent bg-raven-accent/15 px-2.5 py-0.5 rounded-md border border-raven-accent/30 font-medium">
              {quickFeedback}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {sessionState === "streaming" && hasFirstFrame ? (
            <span className="text-[10.5px] font-mono text-raven-success bg-raven-success/10 px-2 py-0.5 rounded border border-raven-success/20">
              {videoDimensions.width} x {videoDimensions.height} px
            </span>
          ) : deviceDisplayMetrics ? (
            <span
              title="Panel nativo del terminal detectado vía ADB"
              className="text-[10.5px] font-mono text-raven-accent bg-raven-accent/10 px-2 py-0.5 rounded border border-raven-accent/20 hidden sm:inline-block"
            >
              Panel: {deviceDisplayMetrics.physicalWidth} x {deviceDisplayMetrics.physicalHeight}
            </span>
          ) : null}
          <div className="relative">
            <select
              aria-label="Resolución de transmisión"
              value={resolution}
              onChange={(e) => {
                const nextRes = e.target.value as ResolutionPreset;
                setResolution(nextRes);
                if (sessionState === "streaming") {
                  void handleStartStreaming(nextRes, quality);
                }
              }}
              className="appearance-none bg-raven-elevated border border-raven-border hover:border-raven-accent/40 rounded-md pl-2.5 pr-6 py-1 text-[11px] text-raven-text font-medium focus:outline-none focus:border-raven-accent cursor-pointer"
            >
              {RESOLUTIONS.map((item) => (
                <option
                  key={item}
                  value={item}
                  className="bg-raven-surface text-raven-text"
                >
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 text-raven-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
          </div>

          <div className="relative">
            <select
              aria-label="Calidad de transmisión"
              value={quality}
              onChange={(e) => {
                const nextQual = e.target.value as StreamQualityPreset;
                setQuality(nextQual);
                if (sessionState === "streaming") {
                  void handleStartStreaming(resolution, nextQual);
                }
              }}
              className="appearance-none bg-raven-elevated border border-raven-border hover:border-raven-accent/40 rounded-md pl-2.5 pr-6 py-1 text-[11px] text-raven-text font-medium focus:outline-none focus:border-raven-accent cursor-pointer"
            >
              {QUALITIES.map((item) => (
                <option
                  key={item}
                  value={item}
                  className="bg-raven-surface text-raven-text"
                >
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 text-raven-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {errorMessage ? (
        <div className="px-2.5 py-1.5 rounded-lg bg-raven-danger/10 border border-raven-danger/30 flex items-center justify-between gap-2 text-[11px] text-raven-danger shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{errorMessage}</span>
          </div>
          {selectedSerial && isDeviceAuthorized ? (
            <button
              type="button"
              onClick={() => void handleStartStreaming()}
              className="px-2 py-0.5 rounded bg-raven-danger/20 hover:bg-raven-danger/30 text-raven-text font-medium shrink-0"
            >
              Reintentar
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Main viewport + right hardware controls */}
      <div
        ref={viewportContainerRef}
        className="flex-1 min-h-0 flex items-center justify-center gap-3.5 py-1"
      >
        {/* Smartphone chassis */}
        <div
          style={{
            aspectRatio: `${videoDimensions.width} / ${videoDimensions.height}`,
          }}
          className={`relative transition-all duration-300 ${
            borderlessMode
              ? isLandscape
                ? "w-full max-w-[1440px] h-full max-h-full rounded-xl border border-raven-border"
                : expandedMode
                  ? "h-full max-h-full rounded-xl border border-raven-border"
                  : "h-full max-h-[580px] rounded-xl border border-raven-border"
              : isLandscape
                ? "w-full max-w-[1440px] h-full max-h-full rounded-[28px] border-[3px] border-[#2C2D3A]"
                : expandedMode
                  ? "h-full max-h-full rounded-[28px] border-[3px] border-[#2C2D3A]"
                  : "h-full max-h-[560px] rounded-[28px] border-[3px] border-[#2C2D3A]"
          } bg-[#07080F] shadow-[0_14px_40px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col justify-between select-none`}
        >
          {/* Live H.264 WebCodecs Canvas (visible when streaming) */}
          <canvas
            ref={canvasRef}
            tabIndex={0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onWheel={handleWheel}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            onContextMenu={(e) => {
              e.preventDefault();
              if (sessionState === "streaming") {
                void scrcpyIpcService.sendControl({ type: "back_or_screen_on" });
              }
            }}
            className={`absolute inset-0 w-full h-full object-contain bg-black focus:outline-none touch-none ${
              sessionState === "streaming" && hasFirstFrame
                ? "z-20 cursor-pointer opacity-100"
                : "opacity-0 pointer-events-none"
            }`}
          />

          {/* Connecting / Starting overlay */}
          {(sessionState === "starting" ||
            sessionState === "connecting" ||
            (sessionState === "streaming" && !hasFirstFrame)) && (
            <div className="absolute inset-0 z-30 bg-[#0A0A0D]/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-2.5">
              <Loader2 className="w-7 h-7 text-raven-accent animate-spin" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-raven-text">
                  {sessionState === "starting"
                    ? "Iniciando scrcpy-server v5.0.1..."
                    : "Sincronizando flujo H.264..."}
                </p>
                <p className="text-[11px] text-raven-muted">
                  Estableciendo túnel de vídeo y control de baja latencia
                </p>
              </div>
            </div>
          )}

          {/* Static Home Screen Preview (visible when idle) */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0E23] via-[#131836] to-[#06070D]" />
          <img
            src={phoneWallpaper}
            alt=""
            aria-hidden="true"
            className="absolute inset-x-0 top-[14%] w-full h-[52%] object-cover opacity-90 pointer-events-none"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/90 pointer-events-none" />

          {/* Android status bar */}
          <div className="relative z-10 flex items-center justify-between px-3.5 pt-2 text-[9.5px] font-medium text-white/90">
            <span>{initialConfig.clockTime}</span>
            <span className="w-2 h-2 rounded-full bg-black ring-1 ring-white/15" />
            <div className="flex items-center gap-1">
              <Wifi className="w-2.5 h-2.5" />
              <div className="w-3.5 h-2 rounded-[2px] border border-white/75 p-[1px] flex items-center">
                <div className="h-full w-3/4 bg-white rounded-[1px]" />
              </div>
            </div>
          </div>

          {/* Clock + Weather widget */}
          <div className="relative z-10 px-4 pt-3 flex items-start justify-between">
            <div>
              <div className="text-[32px] font-light tracking-tight text-white leading-none">
                {initialConfig.clockTime}
              </div>
              <div className="text-[10px] text-white/80 mt-1">
                {initialConfig.dateLabel}
              </div>
            </div>

            <div className="flex flex-col items-end pt-1">
              <div className="relative w-8 h-6 flex items-center justify-end">
                <span className="w-4 h-4 rounded-full bg-[#F5AE60] shadow-[0_0_10px_rgba(245,174,96,0.7)]" />
                <span className="absolute left-0.5 bottom-0.5 w-4 h-2.5 rounded-full bg-white/90" />
              </div>
              <span className="text-[8.5px] text-white/75 mt-0.5">
                {initialConfig.weatherLabel}
              </span>
            </div>
          </div>

          {/* Interactive quick-start pill in center of phone when device is ready */}
          <div className="relative z-10 flex-1 flex items-center justify-center px-3">
            {sessionState === "idle" && selectedSerial && isDeviceAuthorized ? (
              <button
                type="button"
                onClick={() => void handleStartStreaming()}
                className="px-3.5 py-2 rounded-xl bg-raven-base/80 hover:bg-raven-accent border border-raven-accent/60 text-white text-[11px] font-semibold flex items-center gap-2 shadow-lg backdrop-blur-md transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Iniciar control en vivo</span>
              </button>
            ) : null}
          </div>

          {/* Home screen launcher icons */}
          <div className="relative z-10 px-3 pb-2 space-y-3">
            <div className="grid grid-cols-4 gap-x-2 gap-y-2.5 text-center">
              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7EA6FF] to-[#8C68F6] flex items-center justify-center shadow-md">
                  <ImageIcon className="w-4 h-4 text-white" />
                </div>
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Galería
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <BrandAppIcon
                  brand="playstore"
                  className="w-9 h-9 rounded-xl shadow-md"
                />
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Play Store
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-md">
                  <Folder className="w-4 h-4 text-[#F5AE60] fill-[#F5AE60]" />
                </div>
                <span className="text-[8px] text-white/90 leading-tight line-clamp-1 w-full">
                  Gestor de
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6464] to-[#E0315A] flex items-center justify-center shadow-md">
                  <Music className="w-4 h-4 text-white" />
                </div>
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Música
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 p-1.5 grid grid-cols-3 gap-0.5 shadow-md">
                  <span className="rounded-full bg-[#4285F4]" />
                  <span className="rounded-full bg-[#EA4335]" />
                  <span className="rounded-full bg-[#FBBC05]" />
                  <span className="rounded-full bg-[#34A853]" />
                  <span className="rounded-full bg-white" />
                  <span className="rounded-full bg-[#FF0000]" />
                  <span className="rounded-full bg-[#4285F4]" />
                  <span className="rounded-full bg-[#34A853]" />
                  <span className="rounded-full bg-[#EA4335]" />
                </div>
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Google
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2ED573] to-[#10AC84] flex items-center justify-center shadow-md">
                  <Shield className="w-4 h-4 text-white fill-white/20" />
                </div>
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Seguridad
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#5F9DF7] via-[#9B6BFF] to-[#E84393] flex items-center justify-center shadow-md">
                  <Paintbrush className="w-4 h-4 text-white" />
                </div>
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Temas
                </span>
              </div>

              <div className="flex flex-col items-center gap-1">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FFB142] to-[#FF793F] flex items-center justify-center shadow-md">
                  <Trash2 className="w-4 h-4 text-white" />
                </div>
                <span className="text-[8.5px] text-white/90 truncate w-full">
                  Limpiador
                </span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-1 pt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              <span className="w-1 h-1 rounded-full bg-white/40" />
            </div>

            <div className="grid grid-cols-4 gap-2 pt-0.5">
              <div className="flex justify-center">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2ED573] to-[#1EAE60] flex items-center justify-center shadow-md">
                  <Phone className="w-4 h-4 text-white fill-white" />
                </div>
              </div>
              <div className="flex justify-center">
                <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-md">
                  <MessageSquare className="w-4 h-4 text-[#2B7FFF] fill-[#2B7FFF]" />
                </div>
              </div>
              <div className="flex justify-center">
                <BrandAppIcon
                  brand="chrome"
                  className="w-9 h-9 rounded-xl shadow-md"
                />
              </div>
              <div className="flex justify-center">
                <div className="w-9 h-9 rounded-xl bg-[#E5E7EB] flex items-center justify-center shadow-md">
                  <div className="w-5 h-5 rounded-full bg-[#1F2937] ring-2 ring-[#4B5563] flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-[#60A5FA]" />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-center pt-1">
              <span className="w-16 h-1 rounded-full bg-white/80" />
            </div>
          </div>
        </div>

        {/* Right hardware control buttons (operated directly via ADB) */}
        <div className="flex flex-col gap-1.5 shrink-0">
          {!isHardwareCollapsed &&
            hardwareButtons.map((btn) => {
              const isPressed = activeHardwareBtn === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => void handleHardwareButtonClick(btn.id)}
                  disabled={!canUseAdbControls}
                  title={
                    canUseAdbControls
                      ? `Enviar ${btn.label} al dispositivo por ADB`
                      : `Conecta un dispositivo autorizado para usar ${btn.label}`
                  }
                  className={`w-[68px] py-2 px-1.5 rounded-lg border flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer active:scale-95 disabled:opacity-40 disabled:pointer-events-none ${
                    isPressed
                      ? "bg-raven-accent/20 border-raven-accent text-raven-text shadow-[0_0_12px_rgba(155,131,245,0.25)]"
                      : "bg-raven-elevated/90 hover:bg-raven-elevated border-raven-border hover:border-raven-accent/50"
                  }`}
                >
                  <span
                    className={`transition-colors ${
                      isPressed
                        ? "text-raven-accent"
                        : "text-raven-text/90 group-hover:text-raven-accent"
                    }`}
                  >
                    {renderHardwareIcon(btn.id)}
                  </span>
                  <span
                    className={`text-[10px] font-medium leading-none transition-colors ${
                      isPressed
                        ? "text-raven-text"
                        : "text-raven-muted group-hover:text-raven-text"
                    }`}
                  >
                    {btn.label}
                  </span>
                </button>
              );
            })}

          {!isHardwareCollapsed && (
            <button
              type="button"
              onClick={() => void handleQuickScreenshot()}
              disabled={!canUseAdbControls || isTakingScreenshot}
              title="Capturar pantalla actual en alta resolución"
              className={`w-[68px] py-2 px-1.5 rounded-lg border flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer active:scale-95 disabled:opacity-40 disabled:pointer-events-none ${
                screenshotSuccess
                  ? "bg-raven-success/20 border-raven-success text-raven-success"
                  : "bg-raven-elevated/90 hover:bg-raven-elevated border-raven-border hover:border-raven-accent/50"
              }`}
            >
              {isTakingScreenshot ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-raven-accent" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-raven-text/90 group-hover:text-raven-accent" />
              )}
              <span className="text-[10px] font-medium leading-none text-raven-muted group-hover:text-raven-text">
                {screenshotSuccess ? "Guardada" : "Captura"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsHardwareCollapsed((prev) => !prev)}
            title={
              isHardwareCollapsed
                ? "Mostrar controles físicos"
                : "Contraer controles físicos"
            }
            className="w-[68px] py-1.5 rounded-lg bg-raven-elevated/60 hover:bg-raven-elevated border border-raven-border hover:border-raven-accent/40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors mt-0.5 cursor-pointer"
          >
            {isHardwareCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Bottom indicator bar matching reference */}
      <div className="flex items-center justify-center gap-5 pt-1 text-raven-muted shrink-0">
        <button
          type="button"
          onClick={() => void handleHardwareButtonClick("back")}
          disabled={!canUseAdbControls}
          aria-label="Atrás"
          className="hover:text-raven-text disabled:opacity-40 transition-colors p-0.5 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-center gap-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              sessionState === "streaming" ? "bg-raven-success" : "bg-raven-muted"
            }`}
          />
          <span className="w-1.5 h-1.5 rounded-full bg-raven-border" />
          <span className="w-1.5 h-1.5 rounded-full bg-raven-border" />
        </div>
        <button
          type="button"
          onClick={() => onRequestExpand?.()}
          aria-label="Vista ampliada"
          className="hover:text-raven-text transition-colors p-0.5"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Modal: Confirm Reboot */}
      {pendingReboot && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-raven-panel border border-raven-border rounded-xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-raven-warning/15 border border-raven-warning/30 flex items-center justify-center text-raven-warning shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-raven-text">
                  Confirmar reinicio del dispositivo
                </h3>
                <p className="text-xs text-raven-muted">
                  Modo: <span className="font-mono text-raven-accent uppercase">{pendingReboot}</span>
                </p>
              </div>
            </div>

            <p className="text-xs text-raven-text/80 leading-relaxed">
              El dispositivo se desconectará temporalmente de ADB y la sesión de pantalla se cerrará durante el reinicio. ¿Deseas proceder?
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-raven-border">
              <button
                type="button"
                onClick={() => setPendingReboot(null)}
                disabled={isRebooting}
                className="px-3.5 py-1.5 rounded-lg border border-raven-border bg-raven-elevated text-xs font-medium text-raven-text hover:bg-raven-border transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReboot()}
                disabled={isRebooting}
                className="px-4 py-1.5 rounded-lg bg-raven-warning/20 border border-raven-warning/40 text-xs font-semibold text-raven-warning hover:bg-raven-warning/30 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isRebooting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Reiniciando...</span>
                  </>
                ) : (
                  <>
                    <Power className="w-3.5 h-3.5" />
                    <span>Reiniciar ahora</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Logcat Inspector */}
      {isLogcatOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[85vh] bg-raven-panel border border-raven-border rounded-xl flex flex-col overflow-hidden shadow-2xl">
            {/* Logcat Header */}
            <div className="px-5 py-3.5 border-b border-raven-border flex items-center justify-between gap-3 bg-raven-surface shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-raven-accent/15 border border-raven-accent/30 flex items-center justify-center text-raven-accent">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-raven-text">
                    Inspector Logcat
                  </h3>
                  <p className="text-[11px] text-raven-muted font-mono">
                    {selectedSerial ?? "Sin dispositivo"} &middot; {logcatResult?.lineCount ?? 0} lineas capturadas
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={logcatLines}
                  onChange={(e) => setLogcatLines(Number(e.target.value))}
                  className="px-2.5 py-1 text-xs bg-raven-elevated border border-raven-border rounded-md text-raven-text focus:outline-hidden focus:border-raven-accent cursor-pointer"
                >
                  <option value={100}>100 lineas</option>
                  <option value={250}>250 lineas</option>
                  <option value={500}>500 lineas</option>
                  <option value={1000}>1000 lineas</option>
                </select>

                <button
                  type="button"
                  onClick={() => void handleFetchLogcat()}
                  disabled={isLogcatLoading}
                  title="Actualizar logcat"
                  className="px-2.5 py-1 rounded-md bg-raven-elevated hover:bg-raven-border border border-raven-border text-xs text-raven-text flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLogcatLoading ? "animate-spin" : ""}`} />
                  <span>Refrescar</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadLogcat}
                  disabled={!logcatResult}
                  title="Descargar archivo de texto"
                  className="px-2.5 py-1 rounded-md bg-raven-elevated hover:bg-raven-border border border-raven-border text-xs text-raven-text flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsLogcatOpen(false)}
                  className="p-1 rounded-md hover:bg-raven-elevated text-raven-muted hover:text-raven-text transition-colors cursor-pointer ml-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="px-5 py-2.5 bg-raven-bg border-b border-raven-border flex items-center gap-3 shrink-0">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-raven-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logcatSearch}
                  onChange={(e) => setLogcatSearch(e.target.value)}
                  placeholder="Filtrar por texto, tag (ej. AndroidRuntime), PID..."
                  className="w-full bg-raven-panel border border-raven-border rounded-md pl-8 pr-3 py-1 text-xs text-raven-text placeholder:text-raven-muted focus:outline-hidden focus:border-raven-accent font-mono"
                />
              </div>
              {logcatSearch && (
                <button
                  type="button"
                  onClick={() => setLogcatSearch("")}
                  className="text-xs text-raven-muted hover:text-raven-text cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Log Content Area */}
            <div className="flex-1 overflow-auto p-4 bg-raven-bg font-mono text-[11px] leading-relaxed text-raven-text/90 select-text">
              {isLogcatLoading ? (
                <div className="h-48 flex items-center justify-center gap-2 text-raven-muted">
                  <Loader2 className="w-5 h-5 animate-spin text-raven-accent" />
                  <span>Cargando buffer de logcat desde el dispositivo...</span>
                </div>
              ) : !logcatResult ? (
                <div className="h-48 flex flex-col items-center justify-center text-raven-muted">
                  <FileText className="w-8 h-8 opacity-40 mb-2" />
                  <span>No hay logs cargados. Presiona Refrescar para leer el buffer.</span>
                </div>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {logcatResult.lines
                    .filter((line: string) => !logcatSearch || line.toLowerCase().includes(logcatSearch.toLowerCase()))
                    .map((line: string, idx: number) => {
                      const isError = line.includes(" E ") || line.includes("FATAL") || line.includes("Error");
                      const isWarn = line.includes(" W ");
                      const isInfo = line.includes(" I ");
                      return (
                        <div
                          key={idx}
                          className={`px-1.5 py-0.5 rounded-xs transition-colors hover:bg-raven-surface ${
                            isError
                              ? "text-raven-error bg-raven-error/5"
                              : isWarn
                              ? "text-raven-warning bg-raven-warning/5"
                              : isInfo
                              ? "text-sky-300"
                              : "text-raven-text/80"
                          }`}
                        >
                          {line}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </PanelCard>
  );
}
