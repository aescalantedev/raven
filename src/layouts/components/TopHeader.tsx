import {
  Check,
  ChevronDown,
  RefreshCw,
  Settings,
  Smartphone,
  Wifi,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "../../core/components/StatusBadge";
import {
  formatAdbStateLabel,
  formatConnectionMethodLabel,
  resolveDeviceDisplayName,
} from "../../features/device/models/device.model";
import type {
  AdbDeviceDetails,
  AdbDeviceListItem,
  AdbEnvironmentStatus,
  IpcError,
} from "../../services/ipc/contracts";
import type { NavigationModuleId, NavigationModuleItem } from "../../types/navigation.types";

interface TopHeaderProps {
  currentModule: NavigationModuleItem;
  adbStatus: AdbEnvironmentStatus | null;
  devices: AdbDeviceListItem[];
  selectedListItem: AdbDeviceListItem | null;
  deviceDetails: AdbDeviceDetails | null;
  isUpdating: boolean;
  lastError: IpcError | null;
  onSelectDevice: (serial: string | null) => Promise<void>;
  onRefresh: () => Promise<void>;
  onSelectModule: (id: NavigationModuleId) => void;
}

export function TopHeader({
  currentModule,
  adbStatus,
  devices,
  selectedListItem,
  deviceDetails,
  isUpdating,
  lastError,
  onSelectDevice,
  onRefresh,
  onSelectModule,
}: TopHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    if (dropdownOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [dropdownOpen]);

  const renderSelectorSummary = () => {
    if (adbStatus && !adbStatus.available) {
      return {
        title: "ADB no disponible",
        subtitle: "Configurar ruta en Ajustes",
        badgeLabel: "Error ADB",
        badgeVariant: "error" as const,
      };
    }

    if (devices.length === 0) {
      return {
        title: "Sin dispositivos",
        subtitle: "Esperando conexión USB / Wi-Fi",
        badgeLabel: "Desconectado",
        badgeVariant: "neutral" as const,
      };
    }

    if (!selectedListItem) {
      return {
        title: "Seleccionar dispositivo",
        subtitle: `${devices.length} detectado(s) en ADB`,
        badgeLabel: "Pendiente",
        badgeVariant: "accent" as const,
      };
    }

    const stateBadge = formatAdbStateLabel(selectedListItem.state);
    const displayName = resolveDeviceDisplayName(selectedListItem, deviceDetails);
    const subtitleParts = [
      deviceDetails?.androidVersion
        ? `Android ${deviceDetails.androidVersion}`
        : formatConnectionMethodLabel(selectedListItem.connectionMethod),
      selectedListItem.serial,
    ];

    return {
      title: displayName,
      subtitle: subtitleParts.join(" · "),
      badgeLabel: stateBadge.label,
      badgeVariant: stateBadge.variant,
    };
  };

  const summary = renderSelectorSummary();

  return (
    <header className="h-[64px] shrink-0 bg-raven-bg border-b border-raven-border px-5 flex items-center justify-between gap-4">
      {/* Left: Section title and subtitle */}
      <div className="min-w-0 flex items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold text-raven-text leading-tight tracking-tight truncate">
            {currentModule.label}
          </h1>
          <p className="text-[11.5px] text-raven-muted truncate mt-0.5">
            {currentModule.description}
          </p>
        </div>

        {lastError && (
          <span
            title={lastError.details ?? lastError.message}
            className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-md bg-raven-error/12 border border-raven-error/30 text-[11px] text-raven-error truncate max-w-[280px]"
          >
            {lastError.message}
          </span>
        )}
      </div>

      {/* Right: Active device selector dropdown and utility icons */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-raven-surface hover:bg-raven-elevated border border-raven-border hover:border-raven-accent/40 transition-colors text-left min-w-[240px]"
          >
            <div className="w-7 h-7 rounded-lg bg-raven-elevated border border-raven-border flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-raven-gold" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold text-raven-text leading-none truncate max-w-[130px]">
                  {summary.title}
                </span>
                <StatusBadge
                  label={summary.badgeLabel}
                  variant={summary.badgeVariant}
                  size="xs"
                />
              </div>
              <div className="text-[10px] text-raven-muted mt-1 leading-none truncate max-w-[200px]">
                {summary.subtitle}
              </div>
            </div>

            <ChevronDown
              className={`w-3.5 h-3.5 text-raven-muted ml-1 shrink-0 transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* Dropdown menu for switching devices explicitly */}
          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-[310px] rounded-xl bg-raven-surface border border-raven-border shadow-[0_14px_34px_rgba(0,0,0,0.75)] z-50 p-2 space-y-1.5">
              <div className="flex items-center justify-between px-2 py-1 text-[10.5px] font-semibold text-raven-muted uppercase tracking-wider">
                <span>Dispositivos ADB ({devices.length})</span>
                <button
                  type="button"
                  onClick={() => void onRefresh()}
                  className="text-raven-accent hover:underline capitalize font-normal"
                >
                  Actualizar
                </button>
              </div>

              {devices.length === 0 ? (
                <div className="px-2.5 py-3 text-[11.5px] text-raven-muted text-center bg-raven-elevated/50 rounded-lg">
                  No se detectaron dispositivos conectados.
                </div>
              ) : (
                <div className="space-y-1 max-h-56 overflow-y-auto raven-scroll">
                  {devices.map((item) => {
                    const isSelected = selectedListItem?.serial === item.serial;
                    const badge = formatAdbStateLabel(item.state);
                    return (
                      <button
                        key={item.serial}
                        type="button"
                        onClick={() => {
                          void onSelectDevice(item.serial);
                          setDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                          isSelected
                            ? "bg-raven-accent/15 border-raven-accent/40 text-raven-text"
                            : "bg-raven-elevated/60 hover:bg-raven-elevated border-transparent text-raven-text"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12px] font-semibold truncate">
                              {item.modelHint ?? item.serial}
                            </span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-raven-accent shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-raven-muted truncate mt-0.5">
                            {item.serial} · {formatConnectionMethodLabel(item.connectionMethod)}
                          </div>
                        </div>
                        <StatusBadge
                          label={badge.label}
                          variant={badge.variant}
                          size="xs"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedListItem && (
                <div className="pt-1 border-t border-raven-border/70 flex justify-between items-center px-1">
                  <button
                    type="button"
                    onClick={() => {
                      void onSelectDevice(null);
                      setDropdownOpen(false);
                    }}
                    className="text-[11px] text-raven-muted hover:text-raven-text px-1.5 py-1"
                  >
                    Deseleccionar actual
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onSelectModule("device");
                    }}
                    className="text-[11px] text-raven-accent hover:underline px-1.5 py-1 font-medium"
                  >
                    Ver ficha completa
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Refresh / Sync status button */}
        <button
          type="button"
          onClick={() => void onRefresh()}
          title={isUpdating ? "Actualizando estado ADB..." : "Refrescar estado ADB"}
          className="w-9 h-9 rounded-xl bg-raven-surface hover:bg-raven-elevated border border-raven-border flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isUpdating ? "animate-spin text-raven-accent" : ""}`} />
        </button>

        {/* Wireless status button */}
        <button
          type="button"
          onClick={() => onSelectModule("device")}
          title="Gestionar dispositivos y conexión inalámbrica ADB"
          className="w-9 h-9 rounded-xl bg-raven-surface hover:bg-raven-elevated border border-raven-border flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
        >
          <Wifi className="w-4 h-4" />
        </button>

        {/* Settings shortcut button */}
        <button
          type="button"
          onClick={() => onSelectModule("settings")}
          title="Configuración de ADB y ajustes"
          className="w-9 h-9 rounded-xl bg-raven-surface hover:bg-raven-elevated border border-raven-border flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
