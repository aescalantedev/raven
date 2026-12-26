import {
  Disc3,
  FastForward,
  Music2,
  Pause,
  Play,
  RefreshCw,
  Rewind,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  DeviceMediaSessionSnapshot,
  MediaControlAction,
} from "../../../services/ipc/contracts";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";

interface MediaPlaybackWidgetProps {
  selectedSerial?: string | null;
  isDeviceAuthorized?: boolean;
  onActionCompleted?: () => void;
}

export function MediaPlaybackWidget({
  selectedSerial = null,
  isDeviceAuthorized = false,
  onActionCompleted,
}: MediaPlaybackWidgetProps) {
  const [session, setSession] = useState<DeviceMediaSessionSnapshot | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDispatching, setIsDispatching] = useState<boolean>(false);

  const fetchMediaSession = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) {
      setSession(null);
      return;
    }
    setIsLoading(true);
    try {
      const res = await diagnosticsIpcService.getMediaSession(selectedSerial);
      if (res.ok) {
        setSession(res.data);
      }
    } finally {
      setIsLoading(false);
    }
  }, [selectedSerial, isDeviceAuthorized]);

  useEffect(() => {
    void fetchMediaSession();
  }, [fetchMediaSession]);

  const handleDispatch = async (action: MediaControlAction) => {
    if (!selectedSerial || !isDeviceAuthorized || isDispatching) return;
    setIsDispatching(true);
    try {
      const res = await diagnosticsIpcService.dispatchMediaAction(
        action,
        selectedSerial,
      );
      if (res.ok) {
        onActionCompleted?.();
        window.setTimeout(() => {
          void fetchMediaSession();
        }, 350);
      }
    } finally {
      setIsDispatching(false);
    }
  };

  const hasSession = Boolean(session?.hasActiveSession);
  const isPlaying = session?.playbackState === "playing";

  return (
    <div className="relative h-full w-full rounded-[24px] bg-m3-surface-container border border-m3-outline-variant/60 p-4 hover:border-m3-outline transition-all flex flex-col justify-between overflow-hidden">
      {/* Background ambient glow */}
      <div
        className="absolute -top-12 -right-12 w-36 h-36 rounded-full blur-2xl opacity-15 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, var(--color-m3-primary) 0%, transparent 70%)",
        }}
      />

      {/* Top Header */}
      <div className="flex items-center justify-between text-[11px] mb-1">
        <div className="flex items-center gap-1.5 font-medium text-m3-on-surface">
          <span
            className={`w-2 h-2 rounded-full ${
              isPlaying
                ? "bg-raven-success animate-pulse"
                : hasSession
                  ? "bg-m3-tertiary"
                  : "bg-m3-outline-variant"
            }`}
          />
          <span>{hasSession ? session?.appLabel : "Control Multimedia"}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 text-[10px] text-m3-on-surface-variant">
            {isPlaying ? "Reproduciendo" : hasSession ? "En pausa" : "ADB Media"}
          </span>
          <button
            type="button"
            onClick={() => void fetchMediaSession()}
            disabled={!isDeviceAuthorized || isLoading}
            aria-label="Actualizar sesión multimedia"
            title="Actualizar sesión multimedia"
            className="p-1 rounded-full text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw
              className={`w-3 h-3 ${isLoading ? "animate-spin text-m3-primary" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Center: Track Art & Meta */}
      {hasSession && session ? (
        <div className="flex items-center gap-3.5 my-auto">
          <div className="relative w-12 h-12 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/60 flex items-center justify-center shrink-0">
            <Disc3
              className={`w-7 h-7 text-m3-primary ${
                isPlaying ? "animate-spin [animation-duration:6s]" : ""
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <h4 className="text-[13.5px] font-semibold text-m3-on-surface truncate leading-tight">
              {session.title || "Pista sin título"}
            </h4>
            <p className="text-[11px] text-m3-on-surface-variant truncate mt-0.5">
              {session.artist || session.album || session.packageName}
            </p>
            {session.album && session.artist && (
              <div className="mt-1">
                <span className="px-2 py-0.5 rounded-full bg-m3-primary-container/60 text-[9.5px] font-medium text-m3-on-primary-container truncate inline-block max-w-full">
                  {session.album}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3 my-auto py-2 text-m3-on-surface-variant">
          <div className="w-11 h-11 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/50 flex items-center justify-center shrink-0">
            <Music2 className="w-5 h-5 opacity-70" />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-m3-on-surface">
              Sin reproducción activa
            </div>
            <div className="text-[11px] text-m3-on-surface-variant">
              Abre Spotify, YouTube o música en tu móvil.
            </div>
          </div>
        </div>
      )}

      {/* Bottom: Transport Controls */}
      <div className="mt-2 pt-2.5 border-t border-m3-outline-variant/40 flex items-center justify-center gap-6">
        <button
          type="button"
          onClick={() => void handleDispatch("previous")}
          disabled={!isDeviceAuthorized || isDispatching}
          aria-label="Anterior"
          title="Anterior"
          className="p-2 rounded-full text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high transition-colors cursor-pointer disabled:opacity-40"
        >
          <Rewind className="w-4 h-4 fill-current" />
        </button>

        <button
          type="button"
          onClick={() => void handleDispatch(isPlaying ? "pause" : "play_pause")}
          disabled={!isDeviceAuthorized || isDispatching}
          aria-label={isPlaying ? "Pausar" : "Reproducir"}
          title={isPlaying ? "Pausar" : "Reproducir"}
          className="w-9 h-9 rounded-full bg-m3-primary text-m3-on-primary flex items-center justify-center hover:opacity-90 active:scale-95 transition-all shadow-sm cursor-pointer disabled:opacity-40"
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void handleDispatch("next")}
          disabled={!isDeviceAuthorized || isDispatching}
          aria-label="Siguiente"
          title="Siguiente"
          className="p-2 rounded-full text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high transition-colors cursor-pointer disabled:opacity-40"
        >
          <FastForward className="w-4 h-4 fill-current" />
        </button>
      </div>
    </div>
  );
}
