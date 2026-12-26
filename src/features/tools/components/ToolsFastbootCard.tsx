import { Cpu, Loader2, RefreshCw, RotateCcw, ShieldCheck, Usb } from "lucide-react";
import { useState } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import type {
  FastbootRebootTarget,
  FastbootSnapshot,
} from "../../../services/ipc/contracts";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";

export function ToolsFastbootCard() {
  const [snapshot, setSnapshot] = useState<FastbootSnapshot | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [busySerial, setBusySerial] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(
    null,
  );

  const handleScan = async () => {
    setIsScanning(true);
    setMessage(null);
    try {
      const res = await toolsIpcService.scanFastbootDevices();
      if (res.ok) {
        setSnapshot(res.data);
        if (!res.data.available) {
          setMessage({
            text: "No se encontró el binario fastboot.exe en platform-tools.",
            isError: true,
          });
        }
      } else {
        setMessage({ text: res.error.message, isError: true });
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleReboot = async (serial: string, target: FastbootRebootTarget) => {
    setBusySerial(serial);
    setMessage(null);
    try {
      const res = await toolsIpcService.rebootFastbootDevice(serial, target);
      if (res.ok) {
        setMessage({ text: res.data.message });
        void handleScan();
      } else {
        setMessage({ text: res.error.message, isError: true });
      }
    } finally {
      setBusySerial(null);
    }
  };

  return (
    <PanelCard
      title="Inspección Fastboot / Bootloader (USB)"
      icon={<Cpu className="w-4 h-4" />}
      headerRight={
        <button
          type="button"
          onClick={() => void handleScan()}
          disabled={isScanning}
          className="px-3 py-1 rounded-full bg-m3-primary-container text-m3-on-primary-container text-[11px] font-semibold flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
        >
          {isScanning ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <RefreshCw className="w-3 h-3" />
          )}
          <span>Detectar Fastboot</span>
        </button>
      }
      className="flex flex-col lg:col-span-2"
    >
      <div className="flex flex-col gap-3 text-xs">
        <p className="text-m3-on-surface-variant leading-relaxed">
          Detecta dispositivos Android conectados por{" "}
          <span className="text-m3-on-surface font-medium">cable USB</span> en
          modo Bootloader / Fastboot, consulta variables de partición (`getvar
          all`) y permite reiniciar de forma segura al sistema o recovery.
        </p>

        {message && (
          <div
            className={`px-3.5 py-2 rounded-2xl border text-[11.5px] ${
              message.isError
                ? "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
                : "bg-raven-success/10 border-raven-success/30 text-raven-success"
            }`}
          >
            {message.text}
          </div>
        )}

        {!snapshot ? (
          <div className="p-4 rounded-2xl bg-m3-surface/65 border border-m3-outline-variant/50 flex items-center gap-3 text-m3-on-surface-variant">
            <Usb className="w-4 h-4 text-m3-primary shrink-0" />
            <span>
              Pulsa <strong>Detectar Fastboot</strong> si tienes un teléfono en
              modo bootloader conectado por USB.
            </span>
          </div>
        ) : snapshot.devices.length === 0 ? (
          <div className="p-4 rounded-2xl bg-m3-surface/65 border border-m3-outline-variant/50 text-m3-on-surface-variant">
            Ningún dispositivo detectado en modo Fastboot actualmente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {snapshot.devices.map((dev) => (
              <div
                key={dev.serial}
                className="p-3.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant/60 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono font-semibold text-m3-on-surface">
                    {dev.serial}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container text-[10px] font-semibold uppercase">
                    {dev.mode}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-m3-on-surface-variant">Producto:</span>{" "}
                    <span className="font-mono text-m3-on-surface">
                      {dev.product ?? "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-m3-on-surface-variant">Slot activo:</span>{" "}
                    <span className="font-mono text-m3-on-surface">
                      {dev.currentSlot ?? "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-m3-primary" />
                    <span className="text-m3-on-surface-variant">Bootloader:</span>{" "}
                    <span className="font-semibold text-m3-on-surface">
                      {dev.unlocked === null
                        ? "—"
                        : dev.unlocked
                          ? "Desbloqueado"
                          : "Bloqueado"}
                    </span>
                  </div>
                  <div>
                    <span className="text-m3-on-surface-variant">Batería:</span>{" "}
                    <span className="font-mono text-m3-on-surface">
                      {dev.batteryVoltage ?? "—"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-m3-outline-variant/50">
                  {(
                    [
                      { id: "system", label: "Reiniciar a Android" },
                      { id: "recovery", label: "Recovery" },
                      { id: "bootloader", label: "Bootloader" },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      disabled={busySerial === dev.serial}
                      onClick={() => void handleReboot(dev.serial, btn.id)}
                      className="px-3 py-1 rounded-full bg-m3-surface-container hover:bg-m3-primary hover:text-m3-on-primary border border-m3-outline-variant/60 text-[11px] font-medium text-m3-on-surface flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{btn.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PanelCard>
  );
}
