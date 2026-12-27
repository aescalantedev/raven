import {
  Bluetooth,
  Lock,
  Moon,
  Volume2,
  Wifi,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { deviceService } from "../../../services/ipc/deviceService";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";

interface QuickHardwareTogglesProps {
  selectedSerial?: string | null;
  isDeviceAuthorized: boolean;
  onActionCompleted?: () => void;
}

export function QuickHardwareToggles({
  selectedSerial,
  isDeviceAuthorized,
  onActionCompleted,
}: QuickHardwareTogglesProps) {
  const [dndActive, setDndActive] = useState<boolean>(false);
  const [wifiActive, setWifiActive] = useState<boolean>(false);
  const [btActive, setBtActive] = useState<boolean>(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const syncHardwareState = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    const res = await diagnosticsIpcService.getHardwareTogglesState(selectedSerial);
    if (res.ok) {
      setWifiActive(res.data.wifiEnabled);
      setBtActive(res.data.bluetoothEnabled);
      setDndActive(res.data.dndEnabled);
    }
  }, [selectedSerial, isDeviceAuthorized]);

  useEffect(() => {
    void syncHardwareState();

    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void syncHardwareState();
      }
    };
    const handleFocus = () => {
      void syncHardwareState();
    };

    document.addEventListener("visibilitychange", handleVisible);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisible);
      window.removeEventListener("focus", handleFocus);
    };
  }, [syncHardwareState]);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 2600);
  };

  const runSystemToggle = async (
    key: string,
    action: "wifi_on" | "wifi_off" | "bluetooth_on" | "bluetooth_off" | "dnd_on" | "dnd_off",
    successMsg: string,
    onSuccess: () => void,
  ) => {
    if (!selectedSerial || !isDeviceAuthorized || busyAction) return;
    setBusyAction(key);
    try {
      const res = await deviceService.executeSystemAction(action, selectedSerial);
      if (res.ok) {
        onSuccess();
        showToast(successMsg);
        onActionCompleted?.();
      } else {
        showToast(res.error.message, true);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleLock = async () => {
    if (!selectedSerial || !isDeviceAuthorized || busyAction) return;
    setBusyAction("lock");
    try {
      const res = await toolsIpcService.toggleScreenLock(selectedSerial);
      if (res.ok) {
        showToast("Botón de encendido enviado");
        onActionCompleted?.();
      } else {
        showToast(res.error.message, true);
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="relative w-full rounded-[24px] bg-m3-surface-container border border-m3-outline-variant/60 p-4 transition-all hover:border-m3-outline flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-[12.5px] font-semibold text-m3-on-surface tracking-tight">
          Controles Rápidos de Hardware
        </h3>
        <span className="text-[10px] text-m3-on-surface-variant font-medium">
          {isDeviceAuthorized ? "ADB Directo" : "Sin dispositivo"}
        </span>
      </div>

      {/* 4 Material 3 Tonal Toggle Buttons */}
      <div className="grid grid-cols-4 gap-2 my-1">
        {/* DND Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = !dndActive;
            void runSystemToggle(
              "dnd",
              next ? "dnd_on" : "dnd_off",
              next ? "No Molestar activado" : "No Molestar desactivado",
              () => setDndActive(next),
            );
          }}
          disabled={!isDeviceAuthorized || busyAction !== null}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-2xl border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            dndActive
              ? "bg-m3-error-container text-m3-on-error-container border-m3-error/40"
              : "bg-m3-surface-container-high border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-highest"
          }`}
        >
          <Moon className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium truncate">No molestar</span>
        </button>

        {/* Screen Lock Toggle */}
        <button
          type="button"
          onClick={() => void handleToggleLock()}
          disabled={!isDeviceAuthorized || busyAction !== null}
          className="group flex flex-col items-center justify-center py-2.5 px-1 rounded-2xl border bg-m3-surface-container-high border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-highest transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          title="Bloquear o despertar pantalla"
        >
          <Lock className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium truncate">Bloquear</span>
        </button>

        {/* Wi-Fi Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = !wifiActive;
            void runSystemToggle(
              "wifi",
              next ? "wifi_on" : "wifi_off",
              next ? "Wi-Fi activado" : "Wi-Fi desactivado",
              () => setWifiActive(next),
            );
          }}
          disabled={!isDeviceAuthorized || busyAction !== null}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-2xl border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            wifiActive
              ? "bg-m3-primary-container text-m3-on-primary-container border-m3-primary/40"
              : "bg-m3-surface-container-high border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-highest"
          }`}
        >
          <Wifi className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium truncate">Wi-Fi</span>
        </button>

        {/* Bluetooth Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = !btActive;
            void runSystemToggle(
              "bt",
              next ? "bluetooth_on" : "bluetooth_off",
              next ? "Bluetooth activado" : "Bluetooth desactivado",
              () => setBtActive(next),
            );
          }}
          disabled={!isDeviceAuthorized || busyAction !== null}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-2xl border transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
            btActive
              ? "bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40"
              : "bg-m3-surface-container-high border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-highest"
          }`}
        >
          <Bluetooth className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-medium truncate">Bluetooth</span>
        </button>
      </div>

      {/* Bottom Row: Audio Forwarding status (honest state) */}
      <div className="mt-2.5 pt-2.5 border-t border-m3-outline-variant/50 flex items-center justify-between opacity-65">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-xl bg-m3-surface-container-high flex items-center justify-center shrink-0">
            <Volume2 className="w-3.5 h-3.5 text-m3-primary" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-m3-on-surface leading-tight truncate">
              Audio scrcpy (PC ↔ Móvil)
            </div>
            <div className="text-[9.5px] text-m3-on-surface-variant leading-tight truncate">
              Pendiente de integrar en stream
            </div>
          </div>
        </div>

        <span className="px-2 py-0.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-[9.5px] font-medium text-m3-on-surface-variant shrink-0">
          Próximamente
        </span>
      </div>

      {/* Floating feedback toast */}
      {toast && (
        <div
          className={`absolute top-2.5 right-3 text-[10.5px] font-medium px-2.5 py-0.5 rounded-full border shadow-md ${
            toast.isError
              ? "text-m3-on-error-container bg-m3-error-container border-m3-error/40"
              : "text-m3-on-primary-container bg-m3-primary-container border-m3-primary/40"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
