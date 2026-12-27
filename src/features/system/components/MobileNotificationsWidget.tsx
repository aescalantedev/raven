import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DeviceNotificationItem,
  DeviceNotificationsSnapshot,
} from "../../../services/ipc/contracts";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";

const NOTIFICATION_POLL_INTERVAL_MS = 12_000;

interface MobileNotificationsWidgetProps {
  selectedSerial?: string | null;
  isDeviceAuthorized: boolean;
}

function formatRelativeTime(epochMs: number | null): string {
  if (!epochMs) return "reciente";
  const diffSec = Math.max(0, Math.floor((Date.now() - epochMs) / 1000));
  if (diffSec < 60) return "ahora";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `hace ${diffHr} h`;
  return `hace ${Math.floor(diffHr / 24)} d`;
}

export function MobileNotificationsWidget({
  selectedSerial,
  isDeviceAuthorized,
}: MobileNotificationsWidgetProps) {
  const [snapshot, setSnapshot] = useState<DeviceNotificationsSnapshot | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inFlightRef = useRef<boolean>(false);

  const fetchNotifications = useCallback(
    async (silent = false) => {
      if (!selectedSerial || !isDeviceAuthorized) {
        setSnapshot(null);
        setErrorMsg(null);
        return;
      }

      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (!silent) setIsLoading(true);
      setErrorMsg(null);

      try {
        const res =
          await diagnosticsIpcService.getDeviceNotifications(selectedSerial);
        if (res.ok) {
          setSnapshot(res.data);
        } else {
          setErrorMsg(res.error.message);
        }
      } finally {
        inFlightRef.current = false;
        if (!silent) setIsLoading(false);
      }
    },
    [selectedSerial, isDeviceAuthorized],
  );

  useEffect(() => {
    void fetchNotifications(false);
  }, [fetchNotifications]);

  // Smart polling: only runs while device is authorized, window is visible, and not in hybrid push mode
  useEffect(() => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    if (snapshot?.source === "companion_hybrid") return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchNotifications(true);
      }
    }, NOTIFICATION_POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void fetchNotifications(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [
    selectedSerial,
    isDeviceAuthorized,
    snapshot?.source,
    fetchNotifications,
  ]);

  const items: DeviceNotificationItem[] = snapshot?.items ?? [];
  const isHybrid = snapshot?.source === "companion_hybrid";

  return (
    <div className="relative w-full h-full rounded-[24px] bg-m3-surface-container border border-m3-outline-variant/60 p-4 hover:border-m3-outline transition-all flex flex-col justify-between min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Bell className="w-3.5 h-3.5 text-m3-primary shrink-0" />
          <h3 className="text-[12.5px] font-semibold text-m3-on-surface tracking-tight truncate">
            Notificaciones Móviles
          </h3>
          {items.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container text-[10px] font-semibold shrink-0">
              {items.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="px-2 py-0.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 text-[10px] font-medium text-m3-on-surface-variant"
            title={
              isHybrid
                ? "Modo híbrido activo (app compañera)"
                : "Lectura automática vía ADB cada 12s; respuestas rápidas disponibles con app compañera"
            }
          >
            {isHybrid ? "Híbrido" : "Solo lectura · ADB"}
          </span>

          <button
            type="button"
            onClick={() => void fetchNotifications(false)}
            disabled={!isDeviceAuthorized || isLoading}
            aria-label="Actualizar notificaciones"
            title="Actualizar notificaciones"
            className="p-1.5 rounded-full text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-m3-primary" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div className="flex-1 min-h-0 overflow-y-auto raven-scroll pr-0.5 flex flex-col gap-2">
        {errorMsg ? (
          <div className="py-6 text-center text-[11.5px] text-m3-error">
            {errorMsg}
          </div>
        ) : items.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center text-m3-on-surface-variant gap-1.5 text-[11.5px] my-auto">
            <CheckCheck className="w-5 h-5 text-raven-success/70" />
            <span>
              {isLoading
                ? "Leyendo notificaciones del teléfono..."
                : "No hay notificaciones activas en tu teléfono"}
            </span>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-2xl bg-m3-surface-container-high/80 border border-m3-outline-variant/50 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-5 h-5 rounded-lg bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center text-[10px] font-bold shrink-0">
                    {item.appLabel.charAt(0).toUpperCase()}
                  </div>
                  <span className="font-semibold text-m3-on-surface truncate">
                    {item.appLabel}
                  </span>
                  {item.isOngoing && (
                    <span className="px-1.5 py-0.5 rounded bg-m3-surface-container text-[9px] text-m3-on-surface-variant shrink-0">
                      En curso
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-m3-on-surface-variant font-mono shrink-0">
                  {formatRelativeTime(item.postTimeEpochMs)}
                </span>
              </div>

              <div className="text-[12px] font-medium text-m3-on-surface truncate">
                {item.title}
              </div>
              {item.text && (
                <p className="text-[11px] text-m3-on-surface-variant leading-snug line-clamp-2">
                  {item.text}
                </p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Footer note */}
      <div className="mt-2.5 pt-2 border-t border-m3-outline-variant/40 flex items-center justify-between text-[10px] text-m3-on-surface-variant shrink-0">
        <span>
          {snapshot?.canReply
            ? "Respuestas rápidas habilitadas"
            : "Actualización automática (12s) · Respuestas futuras vía app compañera"}
        </span>
        <span className="font-mono opacity-75">dumpsys notification</span>
      </div>
    </div>
  );
}
