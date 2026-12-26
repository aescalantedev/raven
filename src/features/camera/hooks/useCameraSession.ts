import { useCallback, useEffect, useRef, useState } from "react";
import { cameraIpcService } from "../../../services/ipc/cameraIpc.service";
import type {
  CameraDeviceInfo,
  CameraSessionConfig,
  CameraSessionSnapshot,
  CameraSessionState,
  MediaCaptureItem,
  ScrcpyVideoFramePacket,
} from "../../../services/ipc/contracts";

export interface CameraFeedback {
  type: "success" | "error";
  message: string;
}

export function formatCameraTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

interface UseCameraSessionOptions {
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
}

export function useCameraSession({
  selectedSerial,
  isDeviceAuthorized,
}: UseCameraSessionOptions) {
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("0");
  const [selectedResolution, setSelectedResolution] = useState<number>(1920);
  const [selectedFps, setSelectedFps] = useState<number>(30);
  const [isLoadingCameras, setIsLoadingCameras] = useState<boolean>(false);

  const [sessionState, setSessionState] = useState<CameraSessionState>("idle");
  const [_sessionSnapshot, setSessionSnapshot] =
    useState<CameraSessionSnapshot | null>(null);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isTakingPhoto, setIsTakingPhoto] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [lastSavedMedia, setLastSavedMedia] =
    useState<MediaCaptureItem | null>(null);
  const [feedback, setFeedback] = useState<CameraFeedback | null>(null);

  const [rotation, setRotation] = useState<number>(0);
  const [isMirrored, setIsMirrored] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<VideoDecoder | null>(null);
  const configuredCodecRef = useRef<string | null>(null);
  const [hasFirstFrame, setHasFirstFrame] = useState<boolean>(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>(
    { width: 1920, height: 1080 },
  );

  const showNotification = useCallback(
    (type: "success" | "error", message: string) => {
      setFeedback({ type, message });
      setTimeout(() => {
        setFeedback((curr) => (curr?.message === message ? null : curr));
      }, 4000);
    },
    [],
  );

  const refreshCameraList = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) {
      setCameras([]);
      return;
    }

    setIsLoadingCameras(true);
    setErrorMessage(null);

    try {
      const result = await cameraIpcService.listCameras(selectedSerial);
      if (result.ok) {
        setCameras(result.data);
        if (
          result.data.length > 0 &&
          !result.data.some((cam) => cam.id === selectedCameraId)
        ) {
          setSelectedCameraId(result.data[0].id);
        }
      } else {
        setErrorMessage(result.error.message);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Error al consultar las cámaras del dispositivo",
      );
    } finally {
      setIsLoadingCameras(false);
    }
  }, [selectedSerial, isDeviceAuthorized, selectedCameraId]);

  useEffect(() => {
    void refreshCameraList();
  }, [refreshCameraList]);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const destroyDecoder = useCallback(() => {
    if (decoderRef.current) {
      try {
        if (decoderRef.current.state !== "closed") {
          decoderRef.current.close();
        }
      } catch {
        // Ignore close errors on already-disposed decoder
      }
      decoderRef.current = null;
    }
    configuredCodecRef.current = null;
  }, []);

  const ensureDecoder = useCallback(
    (codecString: string, width: number, height: number): VideoDecoder | null => {
      if (typeof VideoDecoder === "undefined") {
        setErrorMessage(
          "Este entorno WebView2 no dispone de aceleración WebCodecs.",
        );
        return null;
      }

      const key = `${codecString}:${width}x${height}`;
      if (
        decoderRef.current &&
        decoderRef.current.state === "configured" &&
        configuredCodecRef.current === key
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
                if (
                  fw > 0 &&
                  fh > 0 &&
                  (canvas.width !== fw || canvas.height !== fh)
                ) {
                  canvas.width = fw;
                  canvas.height = fh;
                  setDimensions({ width: fw, height: fh });
                }
                const ctx = canvas.getContext("2d", { alpha: false });
                if (ctx) {
                  ctx.drawImage(videoFrame, 0, 0, canvas.width, canvas.height);
                  setHasFirstFrame(true);
                }
              }
            } finally {
              videoFrame.close();
            }
          },
          error: (err: DOMException) => {
            setErrorMessage(`Fallo en el decodificador de vídeo: ${err.message}`);
          },
        });

        decoder.configure({
          codec: codecString,
          codedWidth: width > 0 ? width : 1920,
          codedHeight: height > 0 ? height : 1080,
          optimizeForLatency: true,
        });

        decoderRef.current = decoder;
        configuredCodecRef.current = key;
        return decoder;
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Error al configurar el decodificador de vídeo",
        );
        return null;
      }
    },
    [destroyDecoder],
  );

  const handleVideoFrame = useCallback(
    (frame: ScrcpyVideoFramePacket) => {
      const decoder = ensureDecoder("avc1.64002a", frame.width, frame.height);
      if (!decoder || decoder.state !== "configured") return;

      try {
        const chunk = new EncodedVideoChunk({
          type: frame.isKeyFrame ? "key" : "delta",
          timestamp: frame.ptsUs,
          data: frame.annexBData,
        });
        decoder.decode(chunk);
      } catch {
        // Drop malformed frame gracefully
      }
    },
    [ensureDecoder],
  );

  const handleStartStream = useCallback(async () => {
    if (!selectedSerial || isStarting) return;
    setIsStarting(true);
    setErrorMessage(null);
    setHasFirstFrame(false);

    const activeCam = cameras.find((cam) => cam.id === selectedCameraId);
    const facing = activeCam ? activeCam.facing : "back";
    setIsMirrored(facing === "front");

    const config: CameraSessionConfig = {
      cameraId: selectedCameraId,
      cameraFacing: facing,
      maxSize: selectedResolution,
      fps: selectedFps,
      bitRate: 8_000_000,
      highSpeed: false,
    };

    try {
      const result = await cameraIpcService.startSession(selectedSerial, config, {
        onStatus: (snap) => {
          setSessionSnapshot(snap);
          setSessionState(snap.state);
          if (snap.state === "error" && snap.errorMessage) {
            setErrorMessage(snap.errorMessage);
          }
        },
        onVideoFrame: handleVideoFrame,
      });

      if (result.ok) {
        setSessionSnapshot(result.data);
        setSessionState(result.data.state);
        showNotification("success", "Transmisión de cámara iniciada.");
      } else {
        setErrorMessage(result.error.message);
        setSessionState("error");
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Error al iniciar la cámara",
      );
      setSessionState("error");
    } finally {
      setIsStarting(false);
    }
  }, [
    cameras,
    handleVideoFrame,
    isStarting,
    selectedCameraId,
    selectedFps,
    selectedResolution,
    selectedSerial,
    showNotification,
  ]);

  const handleStopStream = useCallback(async () => {
    destroyDecoder();
    setHasFirstFrame(false);
    try {
      const result = await cameraIpcService.stopSession(
        selectedSerial ?? undefined,
      );
      if (result.ok) {
        setSessionSnapshot(result.data);
        setSessionState("idle");
        showNotification("success", "Cámara detenida correctamente.");
      }
    } catch {
      setSessionState("idle");
    }
  }, [destroyDecoder, selectedSerial, showNotification]);

  const handleTakePhoto = useCallback(async () => {
    if (!selectedSerial || isTakingPhoto) return;
    setIsTakingPhoto(true);
    try {
      const result = await cameraIpcService.takePhoto(selectedSerial);
      if (result.ok) {
        setLastSavedMedia(result.data);
        showNotification("success", `Fotografía guardada: ${result.data.fileName}`);
      } else {
        showNotification("error", result.error.message);
      }
    } catch (err: unknown) {
      showNotification(
        "error",
        err instanceof Error ? err.message : "Error al capturar fotografía",
      );
    } finally {
      setIsTakingPhoto(false);
    }
  }, [isTakingPhoto, selectedSerial, showNotification]);

  const handleToggleRecording = useCallback(async () => {
    if (!selectedSerial) return;

    if (!isRecording) {
      try {
        const result = await cameraIpcService.startRecording(selectedSerial);
        if (result.ok) {
          setIsRecording(true);
          showNotification("success", "Grabación de cámara iniciada.");
        } else {
          showNotification("error", result.error.message);
        }
      } catch (err: unknown) {
        showNotification(
          "error",
          err instanceof Error ? err.message : "Fallo al iniciar grabación",
        );
      }
      return;
    }

    try {
      const result = await cameraIpcService.stopRecording(selectedSerial);
      if (result.ok) {
        setIsRecording(false);
        setLastSavedMedia(result.data);
        showNotification(
          "success",
          `Grabación guardada: ${result.data.fileName} (${result.data.durationSeconds || 0}s)`,
        );
      } else {
        showNotification("error", result.error.message);
      }
    } catch (err: unknown) {
      showNotification(
        "error",
        err instanceof Error ? err.message : "Fallo al detener grabación",
      );
    }
  }, [isRecording, selectedSerial, showNotification]);

  return {
    cameras,
    selectedCameraId,
    setSelectedCameraId,
    selectedResolution,
    setSelectedResolution,
    selectedFps,
    setSelectedFps,
    isLoadingCameras,
    sessionState,
    isStarting,
    errorMessage,
    isTakingPhoto,
    isRecording,
    recordingSeconds,
    lastSavedMedia,
    feedback,
    rotation,
    setRotation,
    isMirrored,
    setIsMirrored,
    canvasRef,
    hasFirstFrame,
    dimensions,
    isStreaming: sessionState === "streaming",
    refreshCameraList,
    handleStartStream,
    handleStopStream,
    handleTakePhoto,
    handleToggleRecording,
  };
}
