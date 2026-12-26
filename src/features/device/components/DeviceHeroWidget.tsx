import {
  BatteryCharging,
  MoreVertical,
  Signal,
  Usb,
  Wifi,
} from "lucide-react";
import type {
  AdbDeviceDetails,
  AdbDeviceListItem,
  SystemDiagnosticsSnapshot,
} from "../../../services/ipc/contracts";
import type { NavigationModuleId } from "../../../types/navigation.types";
import { resolveDeviceDisplayName } from "../models/device.model";

interface DeviceHeroWidgetProps {
  selectedListItem: AdbDeviceListItem | null;
  deviceDetails: AdbDeviceDetails | null;
  diagnostics: SystemDiagnosticsSnapshot | null;
  onNavigateModule: (moduleId: NavigationModuleId) => void;
}

export function DeviceHeroWidget({
  selectedListItem,
  deviceDetails,
  diagnostics,
  onNavigateModule,
}: DeviceHeroWidgetProps) {
  const isConnected = Boolean(selectedListItem && selectedListItem.isAuthorized);
  const displayName = selectedListItem
    ? resolveDeviceDisplayName(selectedListItem, deviceDetails)
    : "Sin dispositivo";

  const isWifi =
    selectedListItem?.connectionMethod === "wireless" ||
    (selectedListItem?.serial.includes(":") ?? false);

  const batteryLevel =
    diagnostics?.battery?.level ?? deviceDetails?.batteryLevel ?? null;
  const isCharging =
    diagnostics?.battery?.isCharging ?? deviceDetails?.isCharging ?? false;
  const tempCelsius = diagnostics?.battery?.temperatureCelsius ?? null;
  const androidVersion = deviceDetails?.androidVersion ?? null;

  // RAM calculations
  const hasRam = Boolean(diagnostics?.memory);
  const ramUsedGb = diagnostics?.memory
    ? (diagnostics.memory.ramUsedKb / (1024 * 1024)).toFixed(1)
    : "—";
  const ramTotalGb = diagnostics?.memory
    ? (diagnostics.memory.ramTotalKb / (1024 * 1024)).toFixed(0)
    : "—";
  const ramPct = diagnostics?.memory?.ramPercentUsed ?? 0;

  // Storage calculations
  const hasStorage = Boolean(diagnostics?.storage);
  const storageUsedGb = diagnostics?.storage
    ? (diagnostics.storage.dataUsedBytes / (1024 * 1024 * 1024)).toFixed(0)
    : "—";
  const storageTotalGb = diagnostics?.storage
    ? (diagnostics.storage.dataTotalBytes / (1024 * 1024 * 1024)).toFixed(0)
    : "—";
  const storagePct = diagnostics?.storage?.dataPercentUsed ?? 0;

  return (
    <div className="relative h-full w-full rounded-[24px] bg-m3-surface-container border border-m3-outline-variant/60 p-4 hover:border-m3-outline transition-all flex items-center">
      {/* Background ambient radial glow using theme accent token */}
      <div
        className="absolute -top-14 -right-14 w-44 h-44 rounded-full blur-3xl opacity-15 pointer-events-none"
        style={{
          background: isConnected
            ? "radial-gradient(circle, var(--color-raven-accent) 0%, transparent 70%)"
            : "radial-gradient(circle, var(--color-raven-muted) 0%, transparent 70%)",
        }}
      />

      <div className="relative z-10 w-full flex items-center gap-4">
        {/* Left: Smartphone Mockup with Battery Display */}
        <div className="shrink-0 flex items-center justify-center">
          <div className="relative w-[96px] h-[170px] rounded-[22px] bg-raven-bg border-[2px] border-raven-border shadow-[0_8px_24px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col justify-between p-2 select-none">
            {/* Screen Wallpaper Gradient with theme accent */}
            <div
              className={`absolute inset-0 transition-opacity duration-300 ${
                isConnected ? "opacity-95" : "opacity-35 grayscale"
              }`}
              style={{
                background:
                  "radial-gradient(130% 90% at 80% 35%, color-mix(in srgb, var(--color-raven-accent) 30%, transparent) 0%, color-mix(in srgb, var(--color-raven-gold) 15%, transparent) 45%, var(--color-raven-bg) 85%)",
              }}
            />

            {/* Screen Bevel Reflection */}
            <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-raven-text/[0.08] to-transparent pointer-events-none" />

            {/* Top Status Bar: Time + Notch + Icons */}
            <div className="relative z-10 flex items-center justify-between text-[8px] text-raven-text/70 font-mono">
              <span>09:41</span>
              <div className="w-1.5 h-1.5 rounded-full bg-raven-bg ring-1 ring-raven-border" />
              <div className="flex items-center gap-1">
                <Signal className="w-2.5 h-2.5 opacity-80" />
                <Wifi className="w-2.5 h-2.5 opacity-80" />
              </div>
            </div>

            {/* Center: Battery Oval Display */}
            <div className="relative z-10 my-auto flex flex-col items-center justify-center text-center">
              <div
                className={`relative w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center transition-all ${
                  isCharging
                    ? "border-raven-success/80 bg-raven-success/15 shadow-[0_0_14px_rgba(74,222,128,0.35)]"
                    : "border-raven-accent/70 bg-raven-accent/15 shadow-[0_0_10px_rgba(155,131,245,0.25)]"
                }`}
              >
                {isCharging && (
                  <BatteryCharging className="w-3.5 h-3.5 text-raven-success animate-pulse leading-none" />
                )}
                <span className="text-[15px] font-bold font-mono tracking-tight text-raven-text leading-none">
                  {batteryLevel !== null ? `${batteryLevel}%` : "--"}
                </span>
                <span className="text-[7.5px] uppercase font-bold text-raven-muted tracking-wider mt-0.5 leading-none">
                  {isCharging ? "Carga" : "Bat"}
                </span>
              </div>

              <span className="text-[8.5px] text-raven-text/80 font-medium mt-1.5 truncate max-w-[82px] leading-tight">
                {isCharging ? "Carga Rápida" : "En batería"}
              </span>
            </div>

            {/* Bottom: Gesture Navigation Bar */}
            <div className="relative z-10 flex justify-center pb-0.5">
              <div className="w-7 h-0.5 rounded-full bg-raven-text/40" />
            </div>
          </div>
        </div>

        {/* Right: Device Title, Badges, and Integrated RAM & Storage Progress Bars */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
          {/* Title Row with Status Pill & Options Button */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2
                  className="text-[17px] font-bold text-raven-text truncate tracking-tight leading-tight"
                  title={displayName}
                >
                  {displayName}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                    isConnected
                      ? "bg-raven-success/15 text-raven-success border border-raven-success/30"
                      : "bg-raven-error/15 text-raven-error border border-raven-error/30"
                  }`}
                >
                  {isConnected ? "Activo" : "Desconectado"}
                </span>
              </div>
              <p className="text-[11.5px] text-m3-on-surface-variant truncate mt-0.5 font-mono">
                {androidVersion ? `Android ${androidVersion} • ` : ""}
                <span className="opacity-80">
                  {selectedListItem?.serial ?? "Sin conexión"}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigateModule("device")}
              title="Configuración de dispositivo"
              className="p-1.5 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest text-m3-on-surface-variant hover:text-m3-on-surface border border-m3-outline-variant/60 transition-colors cursor-pointer shrink-0"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* Badges / Pill Tags Row */}
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium flex items-center gap-1.5 ${
                !isConnected
                  ? "bg-m3-surface-container-high text-m3-on-surface-variant border-m3-outline-variant/60"
                  : isWifi
                    ? "bg-m3-primary-container/60 text-m3-on-primary-container border-m3-primary/30"
                    : "bg-m3-tertiary-container/60 text-m3-on-tertiary-container border-m3-tertiary/30"
              }`}
            >
              {isWifi ? (
                <>
                  <Wifi className="w-3 h-3" />
                  <span>Wi-Fi ADB</span>
                </>
              ) : (
                <>
                  <Usb className="w-3 h-3" />
                  <span>{isConnected ? "USB ADB" : "Desconectado"}</span>
                </>
              )}
            </span>

            {isCharging ? (
              <span className="px-2.5 py-0.5 rounded-full bg-raven-success/15 text-raven-success border border-raven-success/25 text-[11px] font-medium flex items-center gap-1">
                <BatteryCharging className="w-3 h-3" />
                <span>Cargando</span>
              </span>
            ) : null}

            <span className="px-2.5 py-0.5 rounded-full bg-m3-surface-container-high text-m3-on-surface-variant border border-m3-outline-variant/60 text-[11px] font-mono">
              🌡️ {tempCelsius !== null ? `${tempCelsius.toFixed(1)} °C` : "—"}
            </span>
          </div>

          {/* Embedded Resource Progress Bars (RAM & Storage) */}
          <div className="grid grid-cols-2 gap-4 mt-3 pt-2.5 border-t border-raven-border/70">
            {/* RAM Progress Bar */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-raven-muted font-medium">Memoria RAM</span>
                <span className="font-mono text-raven-text font-semibold">
                  {hasRam ? `${ramUsedGb} / ${ramTotalGb} GB` : `${ramUsedGb} / ${ramTotalGb} GB`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-raven-elevated overflow-hidden border border-raven-border">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-raven-error via-raven-warning to-raven-accent transition-all duration-700"
                  style={{ width: `${Math.min(100, Math.max(0, ramPct))}%` }}
                />
              </div>
            </div>

            {/* Storage Progress Bar */}
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-raven-muted font-medium">Almacenamiento</span>
                <span className="font-mono text-raven-text font-semibold">
                  {hasStorage ? `${storageUsedGb} / ${storageTotalGb} GB` : `${storageUsedGb} / ${storageTotalGb} GB`}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-raven-elevated overflow-hidden border border-raven-border">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-raven-accent via-raven-gold to-raven-success transition-all duration-700"
                  style={{ width: `${Math.min(100, Math.max(0, storagePct))}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
