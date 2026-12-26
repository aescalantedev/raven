import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import type { AndroidPackageSummary } from "../../../services/ipc/contracts";
import type { AppsBannerNotice, SortOption } from "../hooks/useAppsManager";
import { AppIconBadge } from "./AppIconBadge";

interface AppsListPaneProps {
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
  filteredPackages: AndroidPackageSummary[];
  isLoadingList: boolean;
  listError: string | null;
  searchQuery: string;
  onChangeSearch: (value: string) => void;
  sortOption: SortOption;
  onChangeSort: (value: SortOption) => void;
  selectedPkgName: string | null;
  actionBusy: string | null;
  bannerNotice: AppsBannerNotice | null;
  onDismissBanner: () => void;
  onRefresh: () => void;
  onSelectPackage: (pkg: AndroidPackageSummary) => void;
  onLaunchPackage: (packageName: string) => void;
  onOpenUninstall: (pkg: AndroidPackageSummary) => void;
}

export function AppsListPane({
  selectedSerial,
  isDeviceAuthorized,
  filteredPackages,
  isLoadingList,
  listError,
  searchQuery,
  onChangeSearch,
  sortOption,
  onChangeSort,
  selectedPkgName,
  actionBusy,
  bannerNotice,
  onDismissBanner,
  onRefresh,
  onSelectPackage,
  onLaunchPackage,
  onOpenUninstall,
}: AppsListPaneProps) {
  const canUseDevice = Boolean(selectedSerial && isDeviceAuthorized);

  return (
    <div className="col-span-5 flex flex-col min-h-0 min-w-0">
      <PanelCard
        title="Paquetes en el dispositivo"
        icon={<Package className="w-4 h-4" />}
        headerRight={
          <div className="flex items-center gap-2">
            <StatusBadge
              label={
                canUseDevice
                  ? `${filteredPackages.length} paquetes`
                  : "Sin dispositivo"
              }
              variant={canUseDevice ? "accent" : "neutral"}
              size="xs"
            />
            <button
              type="button"
              onClick={onRefresh}
              disabled={!canUseDevice || isLoadingList}
              aria-label="Actualizar lista de paquetes"
              title="Actualizar lista de paquetes"
              className="p-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline text-m3-on-surface-variant hover:text-m3-on-surface disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingList ? "animate-spin text-m3-primary" : ""}`}
              />
            </button>
          </div>
        }
        className="h-full min-h-0"
        bodyClassName="flex flex-col min-h-0 gap-2.5"
      >
        {/* Search and Sort bar */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-m3-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Buscar por nombre o identificador (ej. com.whatsapp)..."
              className="w-full bg-m3-surface/75 border border-m3-outline-variant/60 focus:border-m3-primary rounded-full pl-8 pr-3 py-1.5 text-[11.5px] text-m3-on-surface placeholder:text-m3-on-surface-variant/75 focus:outline-none transition-colors"
            />
          </div>

          <div className="relative shrink-0 flex items-center">
            <ArrowUpDown className="w-3 h-3 text-m3-on-surface-variant absolute left-3 pointer-events-none" />
            <select
              aria-label="Ordenar paquetes"
              value={sortOption}
              onChange={(e) => onChangeSort(e.target.value as SortOption)}
              className="appearance-none bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline rounded-full pl-7 pr-3.5 py-1.5 text-[11px] text-m3-on-surface font-medium focus:outline-none focus:border-m3-primary cursor-pointer"
            >
              <option value="name_asc" className="bg-m3-surface-container">
                Nombre (A-Z)
              </option>
              <option value="name_desc" className="bg-m3-surface-container">
                Nombre (Z-A)
              </option>
              <option value="pkg_asc" className="bg-m3-surface-container">
                Paquete (A-Z)
              </option>
            </select>
          </div>
        </div>

        {/* Feedback banner */}
        {bannerNotice ? (
          <div
            className={`p-2.5 rounded-2xl border flex items-start justify-between gap-2 text-[11px] shrink-0 ${
              bannerNotice.kind === "success"
                ? "bg-raven-success/10 border-raven-success/35 text-raven-success"
                : bannerNotice.kind === "error"
                  ? "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
                  : "bg-m3-primary-container/50 border-m3-primary/35 text-m3-on-surface"
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {bannerNotice.kind === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : bannerNotice.kind === "error" ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-m3-primary" />
              )}
              <div className="min-w-0">
                <div className="font-semibold">{bannerNotice.title}</div>
                {bannerNotice.details ? (
                  <div className="text-[10.5px] opacity-90 mt-0.5 break-words">
                    {bannerNotice.details}
                  </div>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissBanner}
              aria-label="Cerrar aviso"
              className="opacity-75 hover:opacity-100 p-0.5 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Package Rows */}
        <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-m3-outline-variant/40 pr-1">
          {!canUseDevice ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2 text-m3-on-surface-variant">
              <Package className="w-8 h-8 opacity-50" />
              <p className="text-xs font-medium text-m3-on-surface">
                Ningún dispositivo autorizado seleccionado
              </p>
            </div>
          ) : isLoadingList ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2.5 text-m3-on-surface-variant">
              <Loader2 className="w-6 h-6 text-m3-primary animate-spin" />
              <p className="text-xs">Consultando paquetes instalados mediante ADB...</p>
            </div>
          ) : listError ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2.5">
              <AlertCircle className="w-6 h-6 text-m3-error" />
              <p className="text-xs text-m3-error font-medium">{listError}</p>
              <button
                type="button"
                onClick={onRefresh}
                className="px-3.5 py-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-xs text-m3-on-surface cursor-pointer"
              >
                Reintentar
              </button>
            </div>
          ) : filteredPackages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-xs text-m3-on-surface-variant">
              No se encontraron paquetes para la búsqueda o categoría seleccionada.
            </div>
          ) : (
            filteredPackages.map((pkg) => {
              const isSelected = pkg.packageName === selectedPkgName;
              const isLaunching = actionBusy === `launch:${pkg.packageName}`;
              return (
                <div
                  key={pkg.packageName}
                  onClick={() => onSelectPackage(pkg)}
                  className={`flex items-center justify-between gap-2.5 py-2.5 px-2.5 rounded-xl transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-m3-primary-container/40 border border-m3-primary/40"
                      : "hover:bg-m3-surface-container-high/50"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <AppIconBadge
                      packageName={pkg.packageName}
                      displayName={pkg.displayName}
                      brandHint={pkg.brandHint}
                      selectedSerial={selectedSerial}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-semibold text-m3-on-surface truncate">
                          {pkg.displayName}
                        </span>
                        {!pkg.enabled ? (
                          <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-m3-tertiary-container text-m3-on-tertiary-container shrink-0">
                            Deshabilitada
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[10.5px] text-m3-on-surface-variant font-mono truncate mt-0.5">
                        {pkg.packageName}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={!pkg.enabled || isLaunching}
                      onClick={() => onLaunchPackage(pkg.packageName)}
                      className="px-2.5 py-1 rounded-full bg-m3-surface-container-high hover:bg-m3-primary hover:text-m3-on-primary border border-m3-outline-variant/60 text-[11px] font-medium text-m3-on-surface transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {isLaunching ? "..." : "Abrir"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenUninstall(pkg)}
                      aria-label="Desinstalar paquete"
                      title="Desinstalar paquete"
                      className="p-1.5 rounded-full bg-m3-surface-container-high hover:bg-m3-error-container/60 border border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-error transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </PanelCard>
    </div>
  );
}
