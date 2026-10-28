import {
  AlertTriangle,
  BatteryCharging,
  Cable,
  CheckCircle2,
  Cpu,
  Hash,
  Loader2,
  RefreshCw,
  Settings,
  ShieldAlert,
  Smartphone,
  Wifi,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import type {
  AdbDeviceDetails,
  AdbDeviceListItem,
  AdbEnvironmentStatus,
  IpcError,
} from "../../../services/ipc/contracts";
import type { NavigationModuleId } from "../../../types/navigation.types";
import {
  formatAdbStateLabel,
  formatConnectionMethodLabel,
  resolveDeviceDisplayName,
} from "../models/device.model";

interface DeviceOverviewCardProps {
  adbStatus: AdbEnvironmentStatus | null;
  devices: AdbDeviceListItem[];
  selectedListItem: AdbDeviceListItem | null;
  deviceDetails: AdbDeviceDetails | null;
  isInitialLoading: boolean;
  isLoadingDetails: boolean;
  lastError: IpcError | null;
  onSelectDevice: (serial: string | null) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNavigateModule: (moduleId: NavigationModuleId) => void;
}

function PhoneThumbnail({ isConnected }: { isConnected: boolean }) {
  return (
    <div className="relative w-[84px] h-[156px] rounded-[16px] bg-[#0B0C14] border-2 border-[#2B2D42] shadow-[0_8px_24px_rgba(0,0,0,0.65)] overflow-hidden shrink-0 flex flex-col justify-between p-1.5">
      <div
        className={`absolute inset-0 transition-opacity ${
          isConnected ? "opacity-95" : "opacity-35 grayscale"
        }`}
        style={{
          background:
            "radial-gradient(120% 85% at 85% 55%, rgba(92, 124, 250, 0.85) 0%, rgba(112, 72, 232, 0.55) 38%, rgba(12, 14, 26, 0.98) 78%)",
        }}
      />
      <div
        className="absolute -right-5 top-4 w-20 h-32 rounded-full blur-md opacity-70"
        style={{
          background:
            "linear-gradient(160deg, rgba(130, 200, 255, 0.75), rgba(155, 131, 245, 0.15))",
        }}
      />
      <div className="relative z-10 flex justify-center pt-0.5">
        <span className="w-1.5 h-1.5 rounded-full bg-black/80 ring-1 ring-white/15" />
      </div>
      <div className="relative z-10 flex justify-center pb-0.5">
        <span className="w-7 h-0.5 rounded-full bg-white/45" />
      </div>
    </div>
  );
}

export function DeviceOverviewCard({
  adbStatus,
  devices,
  selectedListItem,
  deviceDetails,
  isInitialLoading,
  isLoadingDetails,
  lastError,
  onSelectDevice,
  onRefresh,
  onNavigateModule,
}: DeviceOverviewCardProps) {
  // 1. Initial searching state
  if (isInitialLoading) {
    return (
      <PanelCard className="shrink-0" bodyClassName="pt-3.5 pb-3.5">
        <div className="flex items-center gap-3.5 min-h-[156px]">
          <PhoneThumbnail isConnected={false} />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-2 text-raven-text font-semibold text-[14px]">
              <Loader2 className="w-4 h-4 text-raven-accent animate-spin shrink-0" />
              <span>Buscando dispositivos...</span>
            </div>
            <p className="text-[11.5px] text-raven-muted leading-relaxed">
              Consultando el servidor Android Debug Bridge (ADB) local.
            </p>
          </div>
        </div>
      </PanelCard>
    );
  }

  // 2. ADB binary not available or misconfigured
  if (adbStatus && !adbStatus.available) {
    return (
      <PanelCard className="shrink-0" bodyClassName="pt-3.5 pb-3.5">
        <div className="flex items-stretch gap-3.5 min-h-[156px]">
          <PhoneThumbnail isConnected={false} />
          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold text-raven-error truncate">
                  ADB no configurado
                </h3>
                <AlertTriangle className="w-4 h-4 text-raven-error shrink-0" />
              </div>
              <div className="mt-1">
                <StatusBadge label="Binario no encontrado" variant="error" size="xs" />
              </div>
              <p className="mt-2 text-[11px] text-raven-muted leading-snug line-clamp-3">
                {adbStatus.error?.message ??
                  "No se encontró adb.exe en el sistema. Configura su ruta manualmente."}
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => onNavigateModule("settings")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-raven-accent text-[#0A0A0D] font-semibold text-[11px] hover:bg-raven-accent/90 transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Configurar ruta ADB</span>
              </button>
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="p-1.5 rounded-lg bg-raven-elevated border border-raven-border text-raven-muted hover:text-raven-text transition-colors"
                title="Reintentar detección"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </PanelCard>
    );
  }

  // 3. No devices connected
  if (devices.length === 0) {
    return (
      <PanelCard className="shrink-0" bodyClassName="pt-3.5 pb-3.5">
        <div className="flex items-stretch gap-3.5 min-h-[156px]">
          <PhoneThumbnail isConnected={false} />
          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-raven-text truncate">
                  Sin dispositivos
                </h3>
                <button
                  type="button"
                  onClick={() => void onRefresh()}
                  title="Actualizar lista de dispositivos"
                  className="text-raven-muted hover:text-raven-text transition-colors p-0.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-1">
                <StatusBadge label="Desconectado" variant="neutral" size="xs" />
              </div>
              <p className="mt-2 text-[11px] text-raven-muted leading-snug">
                Conecta tu teléfono Android por cable USB con la depuración USB activa o
                mediante ADB inalámbrico.
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-raven-border/60 text-[10.5px] text-raven-muted">
              <button
                type="button"
                onClick={() => onNavigateModule("device")}
                className="inline-flex items-center gap-1 text-raven-gold hover:underline font-medium"
              >
                <Wifi className="w-3 h-3" />
                <span>Vincular por QR / Wi-Fi</span>
              </button>
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="text-raven-accent hover:underline font-medium"
              >
                Buscar ahora
              </button>
            </div>
          </div>
        </div>
      </PanelCard>
    );
  }

  // 4. Devices detected, waiting for explicit user selection
  if (!selectedListItem) {
    return (
      <PanelCard className="shrink-0" bodyClassName="pt-3.5 pb-3.5">
        <div className="flex flex-col justify-between min-h-[156px] gap-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13.5px] font-semibold text-raven-text">
                Selecciona un dispositivo ({devices.length})
              </h3>
              <p className="text-[10.5px] text-raven-muted">
                Elige explícitamente el dispositivo con el que deseas operar:
              </p>
            </div>
            <StatusBadge label="Selección requerida" variant="accent" size="xs" />
          </div>

          <div className="space-y-1.5 max-h-[104px] overflow-y-auto raven-scroll pr-0.5">
            {devices.map((item) => {
              const badge = formatAdbStateLabel(item.state);
              const title = item.modelHint ?? item.serial;
              return (
                <button
                  key={item.serial}
                  type="button"
                  onClick={() => void onSelectDevice(item.serial)}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-raven-elevated/80 hover:bg-raven-elevated border border-raven-border hover:border-raven-accent/50 transition-all text-left"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-raven-text truncate">
                      {title}
                    </div>
                    <div className="text-[10px] font-mono text-raven-muted truncate">
                      {item.serial} · {formatConnectionMethodLabel(item.connectionMethod)}
                    </div>
                  </div>
                  <StatusBadge label={badge.label} variant={badge.variant} size="xs" />
                </button>
              );
            })}
          </div>
        </div>
      </PanelCard>
    );
  }

  // 5. Selected device is unauthorized or offline
  if (!selectedListItem.isAuthorized) {
    const stateBadge = formatAdbStateLabel(selectedListItem.state);
    const isUnauthorized =
      selectedListItem.state === "unauthorized" ||
      selectedListItem.state === "authorizing" ||
      selectedListItem.state === "no_permissions";

    return (
      <PanelCard className="shrink-0" bodyClassName="pt-3.5 pb-3.5">
        <div className="flex items-stretch gap-3.5 min-h-[156px]">
          <PhoneThumbnail isConnected={false} />
          <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[15px] font-semibold text-raven-text truncate">
                  {selectedListItem.modelHint ?? selectedListItem.serial}
                </h3>
                <ShieldAlert className="w-4 h-4 text-raven-warning shrink-0" />
              </div>

              <div className="mt-1">
                <StatusBadge
                  label={stateBadge.label}
                  variant={stateBadge.variant}
                  size="xs"
                />
              </div>

              <p className="mt-2 text-[11px] text-raven-muted leading-snug">
                {isUnauthorized
                  ? "Desbloquea tu teléfono y acepta el diálogo '¿Permitir depuración USB?' para autorizar este equipo."
                  : "El dispositivo aparece como 'offline'. Reconecta el cable o verifica la red inalámbrica."}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-raven-border/60 text-[10.5px]">
              <span className="font-mono text-raven-muted truncate">
                {selectedListItem.serial}
              </span>
              <button
                type="button"
                onClick={() => void onRefresh()}
                className="inline-flex items-center gap-1 text-raven-accent hover:underline font-medium shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Verificar</span>
              </button>
            </div>
          </div>
        </div>
      </PanelCard>
    );
  }

  // 6. Selected device is authorized (`device`) - Display real hardware details
  const displayName = resolveDeviceDisplayName(selectedListItem, deviceDetails);
  const stateBadge = formatAdbStateLabel(selectedListItem.state);
  const isWireless = selectedListItem.connectionMethod === "wireless";
  const androidLabel = deviceDetails?.androidVersion
    ? `Android ${deviceDetails.androidVersion}${
        deviceDetails.sdkInt ? ` (API ${deviceDetails.sdkInt})` : ""
      }`
    : isLoadingDetails
      ? "Consultando versión..."
      : "Versión no disponible";

  const modelAndManufacturer = [
    deviceDetails?.manufacturer,
    deviceDetails?.model ?? selectedListItem.modelHint,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <PanelCard className="shrink-0" bodyClassName="pt-3.5 pb-3.5">
      <div className="flex items-stretch gap-3.5 min-h-[156px]">
        <PhoneThumbnail isConnected={true} />

        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3
                title={displayName}
                className="text-[16px] font-semibold text-raven-text leading-tight truncate"
              >
                {displayName}
              </h3>
              <span
                title={formatConnectionMethodLabel(selectedListItem.connectionMethod)}
                className="text-raven-muted p-0.5 shrink-0"
              >
                {isWireless ? (
                  <Wifi className="w-3.5 h-3.5 text-raven-accent" />
                ) : (
                  <Cable className="w-3.5 h-3.5 text-raven-accent" />
                )}
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              <StatusBadge
                label={stateBadge.label}
                variant={stateBadge.variant}
                size="xs"
              />
              {isLoadingDetails && (
                <Loader2
                  aria-label="Actualizando información del dispositivo"
                  className="w-3 h-3 text-raven-accent animate-spin"
                />
              )}
            </div>
          </div>

          {lastError && (
            <div className="mt-1.5 text-[10.5px] text-raven-warning truncate" title={lastError.message}>
              {lastError.message}
            </div>
          )}

          <ul className="mt-2 space-y-1.5 text-[11.5px] text-raven-muted">
            <li className="flex items-center gap-2">
              <Smartphone className="w-3.5 h-3.5 text-raven-success shrink-0" />
              <span className="text-raven-text/90 truncate">{androidLabel}</span>
            </li>
            <li className="flex items-center gap-2">
              <Hash className="w-3.5 h-3.5 text-raven-accent shrink-0" />
              <span
                title={selectedListItem.serial}
                className="font-mono text-[11px] text-raven-muted truncate"
              >
                {selectedListItem.serial}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-raven-muted shrink-0" />
              <span className="truncate">
                {modelAndManufacturer || "Modelo: No disponible"}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-raven-muted shrink-0" />
                <span className="truncate">
                  {formatConnectionMethodLabel(selectedListItem.connectionMethod)}
                </span>
              </div>
              <div className="flex items-center gap-1 text-raven-text font-semibold text-[12px] shrink-0">
                <BatteryCharging className="w-4 h-4 text-raven-success" />
                <span>
                  {deviceDetails?.batteryLevel !== null &&
                  deviceDetails?.batteryLevel !== undefined
                    ? `${deviceDetails.batteryLevel}%`
                    : "--"}
                </span>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </PanelCard>
  );
}
