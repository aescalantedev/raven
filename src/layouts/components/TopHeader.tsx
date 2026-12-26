import {
  Check,
  ChevronDown,
  LogOut,
  RefreshCw,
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
  onDisconnectDevice: () => Promise<void>;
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
  onDisconnectDevice,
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
    <header className="h-[66px] shrink-0 bg-m3-surface border-b border-m3-outline-variant/50 px-5 flex items-center justify-between gap-4">
      {/* Left: Section title and subtitle */}
      <div className="min-w-0 flex items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-[18px] font-semibold text-m3-on-surface leading-tight tracking-tight truncate">
            {currentModule.label}
          </h1>
          <p className="text-[11.5px] text-m3-on-surface-variant truncate mt-0.5">
            {currentModule.description}
          </p>
        </div>

        {lastError && (
          <span
            title={lastError.details ?? lastError.message}
            className="hidden xl:inline-flex items-center px-3 py-1 rounded-full bg-m3-error-container/60 border border-m3-error/30 text-[11px] text-m3-on-error-container truncate max-w-[280px]"
          >
            {lastError.message}
          </span>
        )}
      </div>

      {/* Right: Contextual device selector pill & refresh */}
      <div className="flex items-center gap-2.5 shrink-0">
        {devices.length === 0 && (
          <button
            type="button"
            onClick={() => onSelectModule("device")}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-m3-primary-container text-m3-on-primary-container text-[12px] font-medium hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>Vincular Wi-Fi</span>
          </button>
        )}

        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-expanded={dropdownOpen}
            aria-label="Seleccionar dispositivo Android"
            className="flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline transition-colors text-left min-w-[240px] cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
          >
            <div className="w-7 h-7 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/50 flex items-center justify-center shrink-0">
              <Smartphone className="w-3.5 h-3.5 text-m3-tertiary" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[12px] font-semibold text-m3-on-surface leading-none truncate max-w-[130px]">
                  {summary.title}
                </span>
                <StatusBadge
                  label={summary.badgeLabel}
                  variant={summary.badgeVariant}
                  size="xs"
                />
              </div>
              <div className="text-[10px] text-m3-on-surface-variant mt-1 leading-none truncate max-w-[200px]">
                {summary.subtitle}
              </div>
            </div>

            <ChevronDown
              className={`w-3.5 h-3.5 text-m3-on-surface-variant ml-1 shrink-0 transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* Material 3 Dropdown menu */}
          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-[316px] rounded-[24px] bg-m3-surface-container-high border border-m3-outline-variant/70 shadow-[0_14px_34px_rgba(0,0,0,0.65)] z-50 p-2.5 space-y-1.5">
              <div className="flex items-center justify-between px-2.5 py-1 text-[10.5px] font-semibold text-m3-on-surface-variant uppercase tracking-wider">
                <span>Dispositivos ADB ({devices.length})</span>
                <button
                  type="button"
                  onClick={() => void onRefresh()}
                  className="text-m3-primary hover:underline capitalize font-medium cursor-pointer"
                >
                  Actualizar
                </button>
              </div>

              {devices.length === 0 ? (
                <div className="px-3 py-3.5 text-[11.5px] text-m3-on-surface-variant text-center bg-m3-surface-container rounded-2xl">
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
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-m3-primary-container/60 border-m3-primary/40 text-m3-on-surface"
                            : "bg-m3-surface-container hover:bg-m3-surface-container-highest border-transparent text-m3-on-surface"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12px] font-semibold truncate">
                              {item.modelHint ?? item.serial}
                            </span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-m3-primary shrink-0" />
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-m3-on-surface-variant truncate mt-0.5">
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
                <div className="pt-1.5 border-t border-m3-outline-variant/50 flex justify-between items-center px-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      void onSelectDevice(null);
                      setDropdownOpen(false);
                    }}
                    className="text-[11px] text-m3-on-surface-variant hover:text-m3-on-surface px-2 py-1 rounded-full cursor-pointer"
                  >
                    Deseleccionar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onSelectModule("device");
                    }}
                    className="text-[11px] text-m3-primary hover:underline px-2 py-1 font-medium cursor-pointer"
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
          aria-label="Refrescar estado ADB"
          title={isUpdating ? "Actualizando estado ADB..." : "Refrescar estado ADB"}
          className="w-9 h-9 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 flex items-center justify-center text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
        >
          <RefreshCw className={`w-4 h-4 ${isUpdating ? "animate-spin text-m3-primary" : ""}`} />
        </button>

        {/* Quick Disconnect button */}
        {selectedListItem && (
          <button
            type="button"
            onClick={() => void onDisconnectDevice()}
            aria-label="Desconectar dispositivo"
            title="Desconectar dispositivo y volver al inicio"
            className="h-9 px-3.5 rounded-full bg-m3-error-container/50 hover:bg-m3-error-container border border-m3-error/35 flex items-center gap-1.5 text-[12px] font-medium text-m3-on-error-container transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Desconectar</span>
          </button>
        )}
      </div>
    </header>
  );
}
