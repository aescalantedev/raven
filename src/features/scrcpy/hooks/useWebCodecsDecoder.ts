import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DisplayDiagnostics,
  ScrcpySessionConfig,
  ScrcpySessionSnapshot,
  ScrcpySessionState,
  ScrcpyVideoFramePacket,
} from "../../../services/ipc/contracts";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import type {
  ResolutionPreset,
  StreamQualityPreset,
} from "../models/scrcpy.model";

export function buildSessionConfig(
  res: ResolutionPreset,
  qual: StreamQualityPreset,
): ScrcpySessionConfig {
  let maxSize = 0; // 0 = native original resolution without downscaling
  if (res.includes("1440")) {
    maxSize = 3200;
  } else if (res.includes("1080")) {
    maxSize = 2400;
  } else if (res.includes("720")) {
    maxSize = 1600;
  }

  let bitRate = 20_000_000;
  let maxFps = 60;
  if (qual.includes("Media")) {
    bitRate = 10_000_000;
    maxFps = 45;
  } else if (qual.includes("Baja")) {
    bitRate = 4_000_000;
    maxFps = 30;
  }

  return {
    maxSize,
    videoBitRate: bitRate,
    maxFps,
  };
}

interface UseWebCodecsDecoderOptions {
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
  initialResolution?: ResolutionPreset;
  initialQuality?: StreamQualityPreset;
  initialOrientation?: "portrait" | "landscape";
  autoStopOnUnmount?: boolean;
}

export function useWebCodecsDecoder({
  selectedSerial,
  isDeviceAuthorized,
  initialResolution = "Nativa (100% Original)",
  initialQuality = "Calidad: Alta",
  initialOrientation = "portrait",
  autoStopOnUnmount = true,
}: UseWebCodecsDecoderOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<VideoDecoder | null>(null);
  const configuredCodecRef = useRef<string | null>(null);
  const codecHintRef = useRef<string>("avc1.64001f");
  const frameCounterRef = useRef<number>(0);

  const [resolution, setResolution] = useState<ResolutionPreset>(initialResolution);
  const [quality, setQuality] = useState<StreamQualityPreset>(initialQuality);
  const [sessionState, setSessionState] = useState<ScrcpySessionState>("idle");
  const [videoDimensions, setVideoDimensions] = useState<{
    width: number;
    height: number;
  }>(() =>
    initialOrientation === "landscape"
      ? { width: 2772, height: 1280 }
      : { width: 1280, height: 2772 },
  );
  const [deviceDisplayMetrics, setDeviceDisplayMetrics] =
    useState<DisplayDiagnostics | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fpsCount, setFpsCount] = useState<number>(0);
  const [hasFirstFrame, setHasFirstFrame] = useState<boolean>(false);

  // Measure live rendered FPS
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

  // Load native display dimensions from ADB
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
        }
      } catch {
        // Ignored
      }
    }
    void fetchDisplayMetrics();
    return () => {
      isCancelled = true;
    };
  }, [selectedSerial, isDeviceAuthorized]);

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
                if (fw > 0 && fh > 0) {
                  if (canvas.width !== fw || canvas.height !== fh) {
                    canvas.width = fw;
                    canvas.height = fh;
                  }
                  setVideoDimensions((prev) => {
                    if (prev.width !== fw || prev.height !== fh) {
                      return { width: fw, height: fh };
                    }
                    return prev;
                  });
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
        // Fallback to baseline profile
        try {
          const fallbackDecoder = new VideoDecoder({
            output: (videoFrame: VideoFrame) => {
              try {
                const canvas = canvasRef.current;
                if (canvas) {
                  const fw = videoFrame.displayWidth || videoFrame.codedWidth;
                  const fh = videoFrame.displayHeight || videoFrame.codedHeight;
                  if (fw > 0 && fh > 0) {
                    if (canvas.width !== fw || canvas.height !== fh) {
                      canvas.width = fw;
                      canvas.height = fh;
                    }
                    setVideoDimensions((prev) => {
                      if (prev.width !== fw || prev.height !== fh) {
                        return { width: fw, height: fh };
                      }
                      return prev;
                    });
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
        void scrcpyIpcService.sendControl({ type: "reset_video" });
      }
    },
    [ensureDecoder, videoDimensions.height, videoDimensions.width],
  );

  const startStreaming = useCallback(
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

  const stopStreaming = useCallback(async () => {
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

  useEffect(() => {
    if (!selectedSerial && sessionState !== "idle") {
      void stopStreaming();
    }
  }, [selectedSerial, sessionState, stopStreaming]);

  useEffect(() => {
    return () => {
      destroyDecoder();
      if (autoStopOnUnmount) {
        void scrcpyIpcService.stopSession();
      }
    };
  }, [autoStopOnUnmount, destroyDecoder]);

  const isLandscape = videoDimensions.width > videoDimensions.height;

  return {
    canvasRef,
    sessionState,
    videoDimensions,
    deviceDisplayMetrics,
    errorMessage,
    fpsCount,
    hasFirstFrame,
    resolution,
    quality,
    isLandscape,
    setResolution,
    setQuality,
    startStreaming,
    stopStreaming,
  };
}
