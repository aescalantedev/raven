import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Play,
  Square,
  CircleDot,
  RotateCw,
  FlipHorizontal,
  RefreshCw,
  Video,
  AlertCircle,
  CheckCircle2,
  Images,
  Smartphone,
  Eye,
  Sliders,
  Sparkles,
} from "lucide-react";
import { cameraIpcService } from "../../../services/ipc/cameraIpc.service";
import type {
  CameraDeviceInfo,
  CameraSessionConfig,
  CameraSessionSnapshot,
  CameraSessionState,
  MediaCaptureItem,
  ScrcpyVideoFramePacket,
} from "../../../services/ipc/contracts";

interface CameraViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
  onOpenGallery?: () => void;
}

export function CameraView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
  onOpenGallery,
}: CameraViewProps) {
  // Discovery & Configurations
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>("0");
  const [selectedResolution, setSelectedResolution] = useState<number>(1920);
  const [selectedFps, setSelectedFps] = useState<number>(30);
  const [isLoadingCameras, setIsLoadingCameras] = useState<boolean>(false);

  // Session & Streaming State
  const [sessionState, setSessionState] = useState<CameraSessionState>("idle");
  const [_sessionSnapshot, setSessionSnapshot] = useState<CameraSessionSnapshot | null>(null);
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Photo & Recording State
  const [isTakingPhoto, setIsTakingPhoto] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [lastSavedMedia, setLastSavedMedia] = useState<MediaCaptureItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Orientation & Mirroring Controls
  const [rotation, setRotation] = useState<number>(0);
  const [isMirrored, setIsMirrored] = useState<boolean>(false);

  // WebCodecs Canvas Decoding
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<VideoDecoder | null>(null);
  const configuredCodecRef = useRef<string | null>(null);
  const [hasFirstFrame, setHasFirstFrame] = useState<boolean>(false);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: 1920,
    height: 1080,
  });

  const showNotification = (type: "success" | "error", message: string) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((curr) => (curr?.message === message ? null : curr));
    }, 4000);
  };

  // 1. Fetch available cameras when target device changes
  const refreshCameraList = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) {
      setCameras([]);
      return;
    }

    setIsLoadingCameras(true);
    setErrorMessage(null);

    try {
      const res = await cameraIpcService.listCameras(selectedSerial);
      if (res.ok) {
        setCameras(res.data);
        if (res.data.length > 0 && !res.data.some((c) => c.id === selectedCameraId)) {
          setSelectedCameraId(res.data[0].id);
        }
      } else {
        setErrorMessage(res.error.message);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Error al consultar las cámaras del dispositivo"
      );
    } finally {
      setIsLoadingCameras(false);
    }
  }, [selectedSerial, isDeviceAuthorized, selectedCameraId]);

  useEffect(() => {
    refreshCameraList();
  }, [refreshCameraList]);

  // Recording timer tick
  useEffect(() => {
    let timer: number | undefined;
    if (isRecording) {
      timer = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setRecordingSeconds(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isRecording]);

  // WebCodecs Decoder Lifecycle
  const destroyDecoder = useCallback(() => {
    if (decoderRef.current) {
      try {
        if (decoderRef.current.state !== "closed") {
          decoderRef.current.close();
        }
      } catch {
        // ignore
      }
      decoderRef.current = null;
    }
    configuredCodecRef.current = null;
  }, []);

  const ensureDecoder = useCallback(
    (codecString: string, w: number, h: number): VideoDecoder | null => {
      if (typeof VideoDecoder === "undefined") {
        setErrorMessage("Este entorno WebView2 no dispone de aceleración WebCodecs.");
        return null;
      }

      const key = `${codecString}:${w}x${h}`;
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
                if (fw > 0 && fh > 0 && (canvas.width !== fw || canvas.height !== fh)) {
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
          codedWidth: w > 0 ? w : 1920,
          codedHeight: h > 0 ? h : 1080,
          optimizeForLatency: true,
        });

        decoderRef.current = decoder;
        configuredCodecRef.current = key;
        return decoder;
      } catch (e: unknown) {
        setErrorMessage(
          e instanceof Error ? e.message : "Error al configurar el decodificador de vídeo"
        );
        return null;
      }
    },
    [destroyDecoder]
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
    [ensureDecoder]
  );

  // 2. Start Camera Session
  const handleStartStream = async () => {
    if (!selectedSerial || isStarting) return;
    setIsStarting(true);
    setErrorMessage(null);
    setHasFirstFrame(false);

    const activeCam = cameras.find((c) => c.id === selectedCameraId);
    const facing = activeCam ? activeCam.facing : "back";

    // Auto mirror if front camera
    if (facing === "front") {
      setIsMirrored(true);
    } else {
      setIsMirrored(false);
    }

    const config: CameraSessionConfig = {
      cameraId: selectedCameraId,
      cameraFacing: facing,
      maxSize: selectedResolution,
      fps: selectedFps,
      bitRate: 8_000_000,
      highSpeed: false,
    };

    try {
      const res = await cameraIpcService.startSession(selectedSerial, config, {
        onStatus: (snap) => {
          setSessionSnapshot(snap);
          setSessionState(snap.state);
          if (snap.state === "error" && snap.errorMessage) {
            setErrorMessage(snap.errorMessage);
          }
        },
        onVideoFrame: handleVideoFrame,
      });

      if (res.ok) {
        setSessionSnapshot(res.data);
        setSessionState(res.data.state);
        showNotification("success", "Transmisión de cámara iniciada.");
      } else {
        setErrorMessage(res.error.message);
        setSessionState("error");
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Error al iniciar la cámara"
      );
      setSessionState("error");
    } finally {
      setIsStarting(false);
    }
  };

  // 3. Stop Camera Session
  const handleStopStream = async () => {
    destroyDecoder();
    setHasFirstFrame(false);
    try {
      const res = await cameraIpcService.stopSession(selectedSerial ?? undefined);
      if (res.ok) {
        setSessionSnapshot(res.data);
        setSessionState("idle");
        showNotification("success", "Cámara detenida correctamente.");
      }
    } catch {
      setSessionState("idle");
    }
  };

  // 4. Take Photo
  const handleTakePhoto = async () => {
    if (!selectedSerial || isTakingPhoto) return;
    setIsTakingPhoto(true);

    try {
      const res = await cameraIpcService.takePhoto(selectedSerial);
      if (res.ok) {
        setLastSavedMedia(res.data);
        showNotification("success", `Fotografía guardada: ${res.data.fileName}`);
      } else {
        showNotification("error", res.error.message);
      }
    } catch (err: unknown) {
      showNotification(
        "error",
        err instanceof Error ? err.message : "Error al capturar fotografía"
      );
    } finally {
      setIsTakingPhoto(false);
    }
  };

  // 5. Toggle Recording
  const handleToggleRecording = async () => {
    if (!selectedSerial) return;

    if (!isRecording) {
      try {
        const res = await cameraIpcService.startRecording(selectedSerial);
        if (res.ok) {
          setIsRecording(true);
          showNotification("success", "Grabación de cámara iniciada.");
        } else {
          showNotification("error", res.error.message);
        }
      } catch (err: unknown) {
        showNotification("error", err instanceof Error ? err.message : "Fallo al iniciar grabación");
      }
    } else {
      try {
        const res = await cameraIpcService.stopRecording(selectedSerial);
        if (res.ok) {
          setIsRecording(false);
          setLastSavedMedia(res.data);
          showNotification(
            "success",
            `Grabación guardada: ${res.data.fileName} (${res.data.durationSeconds || 0}s)`
          );
        } else {
          showNotification("error", res.error.message);
        }
      } catch (err: unknown) {
        showNotification("error", err instanceof Error ? err.message : "Fallo al detener grabación");
      }
    }
  };

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const isStreaming = sessionState === "streaming";

  return (
    <div className="h-full w-full flex flex-col bg-[#0A0A0D] p-6 overflow-hidden">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#292932]">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[#20202A] text-[#9B83F5]">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-[#EAEAF0]">
                Módulo de Cámara Android
              </h1>
              <span className="text-xs px-2 py-0.5 rounded bg-[#20202A] text-[#9B83F5] font-mono">
                fase 7
              </span>
            </div>
            <p className="text-xs text-[#A0A0B3]">
              Acceso nativo a los sensores ópticos de Android vía scrcpy-server en memoria.
            </p>
          </div>
        </div>

        {/* Target device status & shortcuts */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#17171E] border border-[#292932] text-xs">
            <Smartphone className="w-4 h-4 text-[#A0A0B3]" />
            <span className="text-[#A0A0B3]">Dispositivo:</span>
            <span className="font-medium text-[#EAEAF0]">
              {deviceLabel || selectedSerial || "Ninguno"}
            </span>
            {isDeviceAuthorized ? (
              <span className="w-2 h-2 rounded-full bg-[#4ADE80]" title="Autorizado" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#F87171]" title="No autorizado" />
            )}
          </div>

          {onOpenGallery && (
            <button
              onClick={onOpenGallery}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17171E] hover:bg-[#20202A] border border-[#292932] text-xs text-[#EAEAF0] hover:text-[#9B83F5] transition-colors"
              title="Abrir galería de capturas"
            >
              <Images className="w-3.5 h-3.5" />
              <span>Ver Galería</span>
            </button>
          )}
        </div>
      </div>

      {/* Floating feedback alert */}
      {feedback && (
        <div
          className={`my-3 px-4 py-2 rounded-xl border flex items-center gap-2 text-xs transition-all ${
            feedback.type === "success"
              ? "bg-[#4ADE80]/10 border-[#4ADE80]/30 text-[#4ADE80]"
              : "bg-[#F87171]/10 border-[#F87171]/30 text-[#F87171]"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Main Workspace Layout */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-4 gap-6 mt-4">
        {/* Viewport: Live Camera Feed (3 cols) */}
        <div className="lg:col-span-3 flex flex-col bg-[#121217] rounded-xl border border-[#292932] overflow-hidden relative shadow-inner">
          {/* Top Viewport Overlay Badges */}
          <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
            <div className="flex items-center gap-2">
              {isStreaming ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#17171E]/90 backdrop-blur-md border border-[#292932] text-[11px] text-[#4ADE80] font-medium">
                  <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
                  <span>En vivo</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#17171E]/90 backdrop-blur-md border border-[#292932] text-[11px] text-[#A0A0B3]">
                  <Eye className="w-3 h-3" />
                  <span>Detenido</span>
                </div>
              )}

              {isStreaming && (
                <div className="px-2.5 py-1 rounded-md bg-[#17171E]/90 backdrop-blur-md border border-[#292932] text-[11px] text-[#EAEAF0] font-mono">
                  {dimensions.width}x{dimensions.height} · {selectedFps} FPS
                </div>
              )}
            </div>

            {/* Recording badge */}
            {isRecording && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#F87171]/20 backdrop-blur-md border border-[#F87171]/40 text-xs text-[#F87171] font-mono font-medium animate-pulse">
                <CircleDot className="w-3.5 h-3.5" />
                <span>REC {formatTimer(recordingSeconds)}</span>
              </div>
            )}
          </div>

          {/* Canvas or Idle Container */}
          <div className="flex-1 min-h-0 flex items-center justify-center relative p-2 overflow-hidden bg-black/40">
            {isStreaming ? (
              <canvas
                ref={canvasRef}
                style={{
                  transform: `rotate(${rotation}deg) ${isMirrored ? "scaleX(-1)" : ""}`,
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  transition: "transform 0.2s ease-out",
                }}
                className={`rounded-lg shadow-2xl transition-opacity duration-300 ${
                  hasFirstFrame ? "opacity-100" : "opacity-0"
                }`}
              />
            ) : null}

            {/* Idle / Connecting State */}
            {(!isStreaming || !hasFirstFrame) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center z-10">
                {isStarting ? (
                  <>
                    <RefreshCw className="w-10 h-10 text-[#9B83F5] animate-spin mb-3" />
                    <h3 className="text-sm font-medium text-[#EAEAF0]">
                      Iniciando sensor óptico...
                    </h3>
                    <p className="text-xs text-[#A0A0B3] mt-1">
                      Estableciendo conexión por socket abstracto con scrcpy-server.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="p-4 rounded-2xl bg-[#17171E] border border-[#292932] mb-3 text-[#9B83F5]">
                      <Video className="w-10 h-10" />
                    </div>
                    <h3 className="text-sm font-semibold text-[#EAEAF0]">
                      Cámara Android en Espera
                    </h3>
                    <p className="text-xs text-[#A0A0B3] max-w-sm mt-1 mb-4">
                      Selecciona una cámara en el panel lateral y haz clic en &quot;Iniciar Transmisión&quot;
                      para visualizar el flujo de vídeo en tiempo real.
                    </p>
                    {cameras.length > 0 && (
                      <div className="text-[11px] text-[#A0A0B3] bg-[#17171E] border border-[#292932] rounded-lg px-3 py-1.5 flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-[#9B83F5]" />
                        <span>{cameras.length} sensores ópticos detectados en el dispositivo.</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Error Overlay */}
            {errorMessage && (
              <div className="absolute bottom-4 left-4 right-4 z-30 bg-[#F87171]/10 border border-[#F87171]/30 rounded-xl p-3 flex items-start gap-2.5 text-xs text-[#F87171] backdrop-blur-md">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <span className="font-semibold block">Aviso del sistema de cámara:</span>
                  <span>{errorMessage}</span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Viewport Bar: Quick actions */}
          <div className="p-3 bg-[#17171E] border-t border-[#292932] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="p-1.5 rounded-lg bg-[#20202A] hover:bg-[#292932] text-[#EAEAF0] text-xs transition-colors"
                title="Rotar vista previa 90°"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              <button
                onClick={() => setIsMirrored((m) => !m)}
                className={`p-1.5 rounded-lg border text-xs transition-colors ${
                  isMirrored
                    ? "bg-[#9B83F5]/20 border-[#9B83F5]/40 text-[#9B83F5]"
                    : "bg-[#20202A] border-[#292932] text-[#EAEAF0] hover:bg-[#292932]"
                }`}
                title="Volteo horizontal (espejo)"
              >
                <FlipHorizontal className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Capture Buttons inside Viewport */}
            <div className="flex items-center gap-2">
              <button
                onClick={handleTakePhoto}
                disabled={!isStreaming || isTakingPhoto}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#20202A] hover:bg-[#292932] border border-[#292932] text-[#EAEAF0] text-xs font-medium transition-colors disabled:opacity-40"
              >
                <Camera className="w-3.5 h-3.5 text-[#9B83F5]" />
                <span>{isTakingPhoto ? "Capturando..." : "Foto"}</span>
              </button>

              <button
                onClick={handleToggleRecording}
                disabled={!isStreaming}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-40 ${
                  isRecording
                    ? "bg-[#F87171] hover:bg-[#E05252] text-white"
                    : "bg-[#20202A] hover:bg-[#292932] border border-[#292932] text-[#EAEAF0]"
                }`}
              >
                <CircleDot
                  className={`w-3.5 h-3.5 ${isRecording ? "animate-pulse" : "text-[#F87171]"}`}
                />
                <span>{isRecording ? "Detener REC" : "Grabar"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Control Panel: Camera Selectors & Settings (1 col) */}
        <div className="space-y-4 overflow-y-auto">
          {/* Camera Selection Card */}
          <div className="bg-[#17171E] border border-[#292932] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#9B83F5]" />
                <h3 className="text-xs font-semibold text-[#EAEAF0]">
                  Selección de Sensor
                </h3>
              </div>
              <button
                onClick={refreshCameraList}
                disabled={isLoadingCameras || !selectedSerial}
                className="text-xs text-[#A0A0B3] hover:text-[#9B83F5] transition-colors disabled:opacity-40"
                title="Volver a consultar cámaras"
              >
                <RefreshCw
                  className={`w-3 h-3 ${isLoadingCameras ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {cameras.length > 0 ? (
              <div className="space-y-2">
                {cameras.map((cam) => {
                  const isSelected = selectedCameraId === cam.id;
                  return (
                    <button
                      key={cam.id}
                      onClick={() => setSelectedCameraId(cam.id)}
                      disabled={isStreaming}
                      className={`w-full text-left p-2.5 rounded-lg border text-xs transition-all disabled:opacity-50 ${
                        isSelected
                          ? "bg-[#9B83F5]/10 border-[#9B83F5] text-[#EAEAF0]"
                          : "bg-[#20202A]/60 border-[#292932] text-[#A0A0B3] hover:border-[#9B83F5]/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="font-medium text-[#EAEAF0]">
                          {cam.facing === "front" ? "Frontal (Selfie)" : "Trasera (Principal)"}
                        </span>
                        <span className="font-mono text-[10px] text-[#9B83F5]">
                          ID {cam.id}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A0A0B3]">
                        {cam.maxResolution} · {cam.fpsList.join("/")} FPS
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-[#A0A0B3]">
                {isLoadingCameras
                  ? "Consultando sensores en el dispositivo..."
                  : "No se encontraron sensores o el dispositivo está desconectado."}
              </div>
            )}
          </div>

          {/* Stream Settings Card */}
          <div className="bg-[#17171E] border border-[#292932] rounded-xl p-4">
            <h3 className="text-xs font-semibold text-[#EAEAF0] mb-3">
              Parámetros de Vídeo
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[#A0A0B3] block mb-1">Resolución</label>
                <select
                  value={selectedResolution}
                  onChange={(e) => setSelectedResolution(Number(e.target.value))}
                  disabled={isStreaming}
                  className="w-full bg-[#20202A] border border-[#292932] rounded-lg px-3 py-2 text-[#EAEAF0] outline-none focus:border-[#9B83F5] transition-colors disabled:opacity-50"
                >
                  <option value={1920}>Full HD (1920 x 1080)</option>
                  <option value={1280}>HD (1280 x 720)</option>
                  <option value={2560}>2K QHD (2560 x 1440)</option>
                  <option value={3840}>4K Ultra HD (3840 x 2160)</option>
                </select>
              </div>

              <div>
                <label className="text-[#A0A0B3] block mb-1">Tasa de Cuadros</label>
                <select
                  value={selectedFps}
                  onChange={(e) => setSelectedFps(Number(e.target.value))}
                  disabled={isStreaming}
                  className="w-full bg-[#20202A] border border-[#292932] rounded-lg px-3 py-2 text-[#EAEAF0] outline-none focus:border-[#9B83F5] transition-colors disabled:opacity-50"
                >
                  <option value={30}>30 FPS (Recomendado)</option>
                  <option value={60}>60 FPS (Alta fluidez)</option>
                  <option value={24}>24 FPS (Cinemático)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Master Stream Action Button */}
          <div className="bg-[#17171E] border border-[#292932] rounded-xl p-4">
            {isStreaming ? (
              <button
                onClick={handleStopStream}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#F87171] hover:bg-[#E05252] text-white text-xs font-semibold transition-colors"
              >
                <Square className="w-4 h-4 fill-white" />
                <span>Detener Transmisión</span>
              </button>
            ) : (
              <button
                onClick={handleStartStream}
                disabled={isStarting || !selectedSerial || !isDeviceAuthorized}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#9B83F5] hover:bg-[#8B72E8] text-white text-xs font-semibold transition-colors disabled:opacity-40"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Iniciar Transmisión</span>
              </button>
            )}
          </div>

          {/* Last Captured Media Preview */}
          {lastSavedMedia && (
            <div className="bg-[#17171E] border border-[#292932] rounded-xl p-4">
              <span className="text-[11px] font-medium text-[#A0A0B3] block mb-2">
                Última captura generada:
              </span>
              <div className="flex items-center gap-2 text-xs text-[#EAEAF0]">
                {lastSavedMedia.kind === "photo" ? (
                  <Camera className="w-4 h-4 text-[#9B83F5]" />
                ) : (
                  <Video className="w-4 h-4 text-[#F87171]" />
                )}
                <span className="font-mono truncate">{lastSavedMedia.fileName}</span>
              </div>
              <div className="text-[10px] text-[#A0A0B3] mt-1">
                {(lastSavedMedia.sizeBytes / 1024).toFixed(1)} KB · {lastSavedMedia.createdAt}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
