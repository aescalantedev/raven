import {
  Bluetooth,
  Flashlight,
  Moon,
  Volume2,
  Wifi,
} from "lucide-react";
import { useState } from "react";

interface QuickHardwareTogglesProps {
  selectedSerial?: string | null;
  isDeviceAuthorized: boolean;
}

export function QuickHardwareToggles({
  selectedSerial: _selectedSerial,
  isDeviceAuthorized,
}: QuickHardwareTogglesProps) {
  const [dndActive, setDndActive] = useState<boolean>(false);
  const [torchActive, setTorchActive] = useState<boolean>(false);
  const [wifiActive, setWifiActive] = useState<boolean>(true);
  const [btActive, setBtActive] = useState<boolean>(true);
  const [phoneAsSpeaker, setPhoneAsSpeaker] = useState<boolean>(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleToggleTorch = () => {
    setTorchActive((prev) => {
      const next = !prev;
      showToast(next ? "Linterna encendida" : "Linterna apagada");
      return next;
    });
  };

  const handleToggleDnd = () => {
    setDndActive((prev) => {
      const next = !prev;
      showToast(next ? "Modo No Molestar activado" : "No Molestar desactivado");
      return next;
    });
  };

  const handleToggleWifi = () => {
    setWifiActive((prev) => {
      const next = !prev;
      showToast(next ? "Wi-Fi activado" : "Wi-Fi desactivado");
      return next;
    });
  };

  const handleToggleBt = () => {
    setBtActive((prev) => {
      const next = !prev;
      showToast(next ? "Bluetooth activado" : "Bluetooth desactivado");
      return next;
    });
  };

  return (
    <div className="relative w-full rounded-2xl bg-gradient-to-br from-raven-surface via-raven-surface/85 to-raven-elevated/60 border border-raven-border p-3.5 shadow-sm hover:border-raven-accent/30 transition-all flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-[12px] font-bold text-raven-text flex items-center gap-1.5">
          <span>Controles Rápidos de Hardware</span>
        </h3>
        <span className="text-[10px] text-raven-muted font-medium hover:text-raven-text transition-colors cursor-pointer">
          Sonido & Pantalla
        </span>
      </div>

      {/* 4 Big Toggle Buttons in Grid styled with theme tokens */}
      <div className="grid grid-cols-4 gap-2 my-1">
        {/* DND Toggle */}
        <button
          type="button"
          onClick={handleToggleDnd}
          disabled={!isDeviceAuthorized}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border transition-all cursor-pointer ${
            dndActive
              ? "bg-raven-error/20 border-raven-error/50 text-raven-error"
              : "bg-raven-elevated/70 border-raven-border text-raven-muted hover:text-raven-text hover:bg-raven-elevated"
          }`}
        >
          <Moon className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-semibold truncate">No molestar</span>
        </button>

        {/* Torch Toggle */}
        <button
          type="button"
          onClick={handleToggleTorch}
          disabled={!isDeviceAuthorized}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border transition-all cursor-pointer ${
            torchActive
              ? "bg-raven-warning/20 border-raven-warning/50 text-raven-warning"
              : "bg-raven-elevated/70 border-raven-border text-raven-muted hover:text-raven-text hover:bg-raven-elevated"
          }`}
        >
          <Flashlight className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-semibold truncate">Linterna</span>
        </button>

        {/* Wi-Fi Toggle */}
        <button
          type="button"
          onClick={handleToggleWifi}
          disabled={!isDeviceAuthorized}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border transition-all cursor-pointer ${
            wifiActive
              ? "bg-raven-accent/25 border-raven-accent/50 text-raven-accent"
              : "bg-raven-elevated/70 border-raven-border text-raven-muted hover:text-raven-text hover:bg-raven-elevated"
          }`}
        >
          <Wifi className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-semibold truncate">Wi-Fi</span>
        </button>

        {/* Bluetooth Toggle */}
        <button
          type="button"
          onClick={handleToggleBt}
          disabled={!isDeviceAuthorized}
          className={`group flex flex-col items-center justify-center py-2.5 px-1 rounded-xl border transition-all cursor-pointer ${
            btActive
              ? "bg-raven-accent/25 border-raven-accent/50 text-raven-accent"
              : "bg-raven-elevated/70 border-raven-border text-raven-muted hover:text-raven-text hover:bg-raven-elevated"
          }`}
        >
          <Bluetooth className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
          <span className="text-[10px] font-semibold truncate">Bluetooth</span>
        </button>
      </div>

      {/* Bottom Switch: Phone as PC Speaker */}
      <div className="mt-2.5 pt-2 border-t border-raven-border/70 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-raven-elevated flex items-center justify-center shrink-0">
            <Volume2 className="w-3.5 h-3.5 text-raven-accent" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-raven-text leading-tight truncate">
              Móvil como altavoz de PC
            </div>
            <div className="text-[9.5px] text-raven-muted leading-tight truncate">
              Transmite audio del ordenador
            </div>
          </div>
        </div>

        {/* Toggle Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={phoneAsSpeaker}
          onClick={() => {
            const next = !phoneAsSpeaker;
            setPhoneAsSpeaker(next);
            showToast(next ? "Streaming de audio activado" : "Audio desactivado");
          }}
          className={`w-9 h-5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
            phoneAsSpeaker ? "bg-raven-accent" : "bg-raven-elevated border border-raven-border"
          }`}
        >
          <div
            className={`w-4 h-4 rounded-full bg-raven-text transition-transform ${
              phoneAsSpeaker ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Floating feedback toast */}
      {toastMessage && (
        <div className="absolute top-2 right-2 text-[10.5px] font-semibold text-raven-success bg-raven-surface px-2 py-0.5 rounded-full border border-raven-success/30 animate-fade-in shadow-md">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
