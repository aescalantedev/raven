import {
  AlertTriangle,
  Info,
  Loader2,
  Play,
  Power,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import type {
  AndroidPackageDetails,
  AndroidPackageSummary,
  UninstallMode,
} from "../../../services/ipc/contracts";
import { formatAppBytes } from "../hooks/useAppsManager";
import { AppIconBadge } from "./AppIconBadge";

interface AppDetailsPaneProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  selectedSummary: AndroidPackageSummary | null;
  pkgDetails: AndroidPackageDetails | null;
  isLoadingDetails: boolean;
  detailsError: string | null;
  actionBusy: string | null;
  uninstallConfirmTarget: AndroidPackageSummary | null;
  uninstallMode: UninstallMode;
  disableConfirmTarget: AndroidPackageSummary | null;
  onChangeUninstallMode: (mode: UninstallMode) => void;
  onCancelUninstall: () => void;
  onConfirmUninstall: () => void;
  onOpenUninstall: (pkg: AndroidPackageSummary) => void;
  onRequestDisable: (pkg: AndroidPackageSummary) => void;
  onCancelDisable: () => void;
  onToggleEnabled: (pkg: AndroidPackageSummary, enabled: boolean) => void;
  onLaunchPackage: (packageName: string) => void;
}

export function AppDetailsPane({
  selectedSerial,
  deviceLabel,
  selectedSummary,
  pkgDetails,
  isLoadingDetails,
  detailsError,
  actionBusy,
  uninstallConfirmTarget,
  uninstallMode,
  disableConfirmTarget,
  onChangeUninstallMode,
  onCancelUninstall,
  onConfirmUninstall,
  onOpenUninstall,
  onRequestDisable,
  onCancelDisable,
  onToggleEnabled,
  onLaunchPackage,
}: AppDetailsPaneProps) {
  const isEnabled = selectedSummary
    ? (pkgDetails?.enabled ?? selectedSummary.enabled)
    : false;

  return (
    <div className="col-span-4 flex flex-col gap-3.5 min-h-0 min-w-0">
      <PanelCard
        title="Detalles e inspección del paquete"
        icon={<Info className="w-4 h-4" />}
        className="h-full min-h-0"
        bodyClassName="flex flex-col min-h-0 overflow-y-auto raven-scroll gap-3"
      >
        {!selectedSummary ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-2 text-m3-on-surface-variant">
            <Info className="w-7 h-7 opacity-50" />
            <p className="text-xs font-medium text-m3-on-surface">
              Selecciona una aplicación de la lista
            </p>
            <p className="text-[11px]">
              Consulta bajo demanda su versión, ruta de instalación, tamaño y
              acciones disponibles.
            </p>
          </div>
        ) : (
          <>
            {/* Header summary */}
            <div className="p-3 rounded-2xl bg-m3-surface-container-high/80 border border-m3-outline-variant/60 flex items-start gap-3">
              <AppIconBadge
                packageName={selectedSummary.packageName}
                displayName={selectedSummary.displayName}
                brandHint={selectedSummary.brandHint}
                selectedSerial={selectedSerial}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-m3-on-surface truncate">
                  {selectedSummary.displayName}
                </div>
                <div className="text-[11px] font-mono text-m3-on-surface-variant break-all mt-0.5">
                  {selectedSummary.packageName}
                </div>
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  <StatusBadge
                    label={
                      selectedSummary.category === "user"
                        ? "Aplicación de usuario"
                        : "Aplicación del sistema"
                    }
                    variant={
                      selectedSummary.category === "user" ? "accent" : "neutral"
                    }
                    size="xs"
                  />
                  <StatusBadge
                    label={isEnabled ? "Habilitada" : "Deshabilitada"}
                    variant={isEnabled ? "success" : "warning"}
                    size="xs"
                  />
                </div>
              </div>
            </div>

            {/* Uninstall Confirmation */}
            {uninstallConfirmTarget?.packageName === selectedSummary.packageName ? (
              <div className="p-3 rounded-2xl bg-m3-error-container/50 border border-m3-error/40 space-y-2.5">
                <div className="flex items-center gap-2 text-m3-error font-semibold text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Confirmar desinstalación</span>
                </div>
                <p className="text-[11px] text-m3-on-surface leading-relaxed">
                  Vas a desinstalar{" "}
                  <span className="font-mono font-semibold">
                    {uninstallConfirmTarget.packageName}
                  </span>{" "}
                  en{" "}
                  <span className="font-semibold">
                    {deviceLabel ?? selectedSerial}
                  </span>
                  .
                </p>

                <div className="space-y-1.5 pt-1">
                  <label className="flex items-start gap-2 p-2 rounded-xl bg-m3-surface/75 border border-m3-outline-variant/60 cursor-pointer">
                    <input
                      type="radio"
                      name="uninstallMode"
                      checked={uninstallMode === "full"}
                      onChange={() => onChangeUninstallMode("full")}
                      className="mt-0.5 accent-m3-primary"
                    />
                    <div className="text-[11px]">
                      <div className="font-semibold text-m3-on-surface">
                        Desinstalación estándar
                      </div>
                      <div className="text-m3-on-surface-variant text-[10px]">
                        Elimina completamente una app de usuario.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2 p-2 rounded-xl bg-m3-surface/75 border border-m3-outline-variant/60 cursor-pointer">
                    <input
                      type="radio"
                      name="uninstallMode"
                      checked={uninstallMode === "current_user_only"}
                      onChange={() => onChangeUninstallMode("current_user_only")}
                      className="mt-0.5 accent-m3-primary"
                    />
                    <div className="text-[11px]">
                      <div className="font-semibold text-m3-on-surface">
                        Desinstalar para el usuario actual (User 0)
                      </div>
                      <div className="text-m3-on-surface-variant text-[10px]">
                        Compatible con paquetes del sistema sin root.
                      </div>
                    </div>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onCancelUninstall}
                    className="px-3 py-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-[11px] text-m3-on-surface cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={onConfirmUninstall}
                    className="px-3.5 py-1 rounded-full bg-m3-error text-m3-surface text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {actionBusy?.startsWith("uninstall:")
                      ? "Desinstalando..."
                      : "Confirmar"}
                  </button>
                </div>
              </div>
            ) : null}

            {/* Disable Confirmation */}
            {disableConfirmTarget?.packageName === selectedSummary.packageName ? (
              <div className="p-3 rounded-2xl bg-m3-tertiary-container/50 border border-m3-tertiary/40 space-y-2">
                <div className="flex items-center gap-2 text-m3-tertiary font-semibold text-xs">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Confirmar deshabilitación</span>
                </div>
                <p className="text-[11px] text-m3-on-surface leading-relaxed">
                  ¿Deseas deshabilitar{" "}
                  <span className="font-mono font-semibold">
                    {disableConfirmTarget.packageName}
                  </span>
                  ?
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onCancelDisable}
                    className="px-3 py-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-[11px] text-m3-on-surface cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => onToggleEnabled(disableConfirmTarget, false)}
                    className="px-3.5 py-1 rounded-full bg-m3-tertiary text-m3-surface text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Deshabilitar
                  </button>
                </div>
              </div>
            ) : null}

            {/* Quick package actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={actionBusy !== null || !isEnabled}
                onClick={() => onLaunchPackage(selectedSummary.packageName)}
                className="py-1.5 px-2.5 rounded-full bg-m3-primary text-m3-on-primary disabled:opacity-40 text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Abrir</span>
              </button>

              {isEnabled ? (
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => onRequestDisable(selectedSummary)}
                  className="py-1.5 px-2.5 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-[11px] font-medium text-m3-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5 text-m3-tertiary" />
                  <span>Deshabilitar</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => onToggleEnabled(selectedSummary, true)}
                  className="py-1.5 px-2.5 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-[11px] font-medium text-m3-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Power className="w-3.5 h-3.5 text-raven-success" />
                  <span>Habilitar</span>
                </button>
              )}

              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => onOpenUninstall(selectedSummary)}
                className="py-1.5 px-2.5 rounded-full bg-m3-error-container/50 hover:bg-m3-error-container border border-m3-error/40 text-m3-on-error-container text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Desinstalar</span>
              </button>
            </div>

            {/* On-demand metadata fields */}
            {isLoadingDetails ? (
              <div className="p-6 flex flex-col items-center justify-center gap-2 text-m3-on-surface-variant">
                <Loader2 className="w-5 h-5 text-m3-primary animate-spin" />
                <span className="text-[11px]">Consultando dumpsys package...</span>
              </div>
            ) : detailsError ? (
              <div className="p-3 rounded-2xl bg-m3-error-container/50 border border-m3-error/40 text-[11px] text-m3-on-error-container">
                {detailsError}
              </div>
            ) : pkgDetails ? (
              <div className="space-y-2 text-[11.5px]">
                <div className="p-3 rounded-2xl bg-m3-surface/65 border border-m3-outline-variant/50 grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-[10px] text-m3-on-surface-variant">Versión</div>
                    <div className="font-medium text-m3-on-surface truncate">
                      {pkgDetails.versionName ?? "No disponible"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-m3-on-surface-variant">Version Code</div>
                    <div className="font-mono text-m3-on-surface truncate">
                      {pkgDetails.versionCode ?? "No disponible"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-m3-on-surface-variant">Tamaño base APK</div>
                    <div className="font-medium text-m3-on-surface">
                      {formatAppBytes(pkgDetails.apkSizeBytes)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-m3-on-surface-variant">Origen de nombre</div>
                    <div className="text-m3-on-surface">
                      {selectedSummary.isInferredName
                        ? "Derivado del ID"
                        : "Nombre conocido"}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-m3-surface/65 border border-m3-outline-variant/50 space-y-1.5">
                  <div>
                    <div className="text-[10px] text-m3-on-surface-variant">
                      Actividad de inicio (Launcher)
                    </div>
                    <div className="font-mono text-[10.5px] text-m3-on-surface break-all">
                      {pkgDetails.launcherActivity ??
                        "Sin actividad LAUNCHER pública"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-m3-on-surface-variant">
                      Ruta de instalación (codePath)
                    </div>
                    <div className="font-mono text-[10.5px] text-m3-on-surface break-all">
                      {pkgDetails.apkPath ??
                        selectedSummary.apkPath ??
                        "No disponible"}
                    </div>
                  </div>
                  {pkgDetails.dataDir ? (
                    <div>
                      <div className="text-[10px] text-m3-on-surface-variant">
                        Directorio de datos
                      </div>
                      <div className="font-mono text-[10.5px] text-m3-on-surface break-all">
                        {pkgDetails.dataDir}
                      </div>
                    </div>
                  ) : null}
                  {pkgDetails.lastUpdateTime ? (
                    <div>
                      <div className="text-[10px] text-m3-on-surface-variant">
                        Última actualización
                      </div>
                      <div className="text-[10px] text-m3-on-surface">
                        {pkgDetails.lastUpdateTime}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        )}
      </PanelCard>
    </div>
  );
}
