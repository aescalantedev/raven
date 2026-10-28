import {
  ChevronDown,
  ExternalLink,
  LayoutGrid,
  Loader2,
  MoreVertical,
  Package,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppIconBadge } from "./AppIconBadge";
import { PanelCard } from "../../../core/components/PanelCard";
import { appsIpcService } from "../../../services/ipc/appsIpc.service";
import type { AndroidPackageSummary } from "../../../services/ipc/contracts";
import type {
  AppCategoryFilter,
  InstalledAndroidApp,
} from "../models/app.model";

interface InstalledAppsPanelProps {
  apps: InstalledAndroidApp[];
  selectedSerial?: string | null;
  isDeviceAuthorized?: boolean;
  onOpenAppsManager?: () => void;
}

export function InstalledAppsPanel({
  selectedSerial = null,
  isDeviceAuthorized = false,
  onOpenAppsManager,
}: InstalledAppsPanelProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [category, setCategory] = useState<AppCategoryFilter>("user");
  const [realPackages, setRealPackages] = useState<AndroidPackageSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [launchingPkg, setLaunchingPkg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const loadPackages = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) {
      setRealPackages([]);
      setErrorMsg(null);
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    const res = await appsIpcService.listPackages(selectedSerial);
    setIsLoading(false);

    if (res.ok) {
      setRealPackages(res.data);
    } else {
      setRealPackages([]);
      setErrorMsg(res.error.message);
    }
  }, [isDeviceAuthorized, selectedSerial]);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  const filteredApps = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    return realPackages.filter((item) => {
      const matchesCategory =
        category === "all" || item.category === category;
      const matchesQuery =
        normalized.length === 0 ||
        item.displayName.toLowerCase().includes(normalized) ||
        item.packageName.toLowerCase().includes(normalized);
      return matchesCategory && matchesQuery;
    });
  }, [realPackages, searchQuery, category]);

  const handleLaunch = async (pkgName: string) => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setLaunchingPkg(pkgName);
    setFeedbackMsg(null);
    const res = await appsIpcService.launchPackage(pkgName, selectedSerial);
    setLaunchingPkg(null);
    if (res.ok) {
      setFeedbackMsg(`Iniciada: ${pkgName}`);
    } else {
      setFeedbackMsg(res.error.message);
    }
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev ? null : prev));
    }, 3500);
  };

  return (
    <PanelCard
      title="Aplicaciones"
      icon={<LayoutGrid className="w-4 h-4" />}
      headerRight={
        <div className="flex items-center gap-1.5">
          {selectedSerial && isDeviceAuthorized ? (
            <button
              type="button"
              onClick={() => void loadPackages()}
              disabled={isLoading}
              title="Actualizar paquetes instalados"
              className="p-1 rounded-md text-raven-muted hover:text-raven-text hover:bg-raven-elevated transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? "animate-spin text-raven-accent" : ""}`}
              />
            </button>
          ) : null}
          {onOpenAppsManager ? (
            <button
              type="button"
              onClick={onOpenAppsManager}
              className="text-[11px] font-medium text-raven-accent hover:text-raven-accent-hover flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Administrar</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          ) : null}
        </div>
      }
      className="flex-[1.35] min-h-0"
      bodyClassName="flex flex-col min-h-0 gap-2.5"
    >
      {/* Search & Category filter bar */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-raven-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar paquete o aplicación..."
            className="w-full bg-raven-bg/70 border border-raven-border focus:border-raven-accent rounded-lg pl-8 pr-2.5 py-1.5 text-[11.5px] text-raven-text placeholder:text-raven-muted/75 focus:outline-none transition-colors"
          />
        </div>

        <div className="relative shrink-0">
          <select
            aria-label="Filtrar categoría de aplicaciones"
            value={category}
            onChange={(e) => setCategory(e.target.value as AppCategoryFilter)}
            className="appearance-none bg-raven-elevated border border-raven-border hover:border-raven-accent/40 rounded-lg pl-3 pr-7 py-1.5 text-[11.5px] text-raven-text font-medium focus:outline-none focus:border-raven-accent cursor-pointer"
          >
            <option value="all" className="bg-raven-surface">
              Todo
            </option>
            <option value="user" className="bg-raven-surface">
              Usuario
            </option>
            <option value="system" className="bg-raven-surface">
              Sistema
            </option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-raven-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {feedbackMsg ? (
        <div className="px-2.5 py-1 rounded-md bg-raven-elevated border border-raven-border text-[10.5px] text-raven-text truncate shrink-0">
          {feedbackMsg}
        </div>
      ) : null}

      {/* Scrollable application rows */}
      <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-raven-border/60 pr-0.5">
        {!selectedSerial || !isDeviceAuthorized ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 gap-2 text-raven-muted">
            <Package className="w-6 h-6 text-raven-muted/60" />
            <p className="text-[11.5px]">
              Conecta y autoriza un dispositivo Android para listar sus aplicaciones instaladas.
            </p>
          </div>
        ) : isLoading ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 gap-2 text-raven-muted">
            <Loader2 className="w-5 h-5 text-raven-accent animate-spin" />
            <p className="text-[11.5px]">Consultando paquetes instalados por ADB...</p>
          </div>
        ) : errorMsg ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 gap-2">
            <p className="text-[11.5px] text-raven-danger">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadPackages()}
              className="px-2.5 py-1 rounded-md bg-raven-elevated border border-raven-border text-[11px] text-raven-text hover:border-raven-accent"
            >
              Reintentar
            </button>
          </div>
        ) : filteredApps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 text-[11.5px] text-raven-muted">
            No se encontraron paquetes que coincidan con el filtro actual.
          </div>
        ) : (
          filteredApps.slice(0, 60).map((app) => (
            <div
              key={app.packageName}
              className="flex items-center justify-between gap-2.5 py-2 first:pt-0.5 last:pb-0.5"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <AppIconBadge
                  packageName={app.packageName}
                  displayName={app.displayName}
                  brandHint={app.brandHint}
                  selectedSerial={selectedSerial}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold text-raven-text leading-tight truncate">
                    {app.displayName}
                  </div>
                  <div className="text-[10.5px] text-raven-muted truncate mt-0.5 font-mono">
                    {app.packageName}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-raven-bg border border-raven-border/70 text-raven-muted">
                  {app.category === "user" ? "Usuario" : "Sistema"}
                </span>
                <button
                  type="button"
                  disabled={launchingPkg === app.packageName || !app.enabled}
                  onClick={() => void handleLaunch(app.packageName)}
                  title={`Iniciar ${app.packageName} en el dispositivo`}
                  className="px-2.5 py-1 rounded-md bg-raven-elevated hover:bg-raven-accent/20 border border-raven-border hover:border-raven-accent/50 text-[11px] font-medium text-raven-text transition-colors cursor-pointer disabled:opacity-40"
                >
                  {launchingPkg === app.packageName ? "..." : "Abrir"}
                </button>
                <button
                  type="button"
                  onClick={onOpenAppsManager}
                  aria-label={`Gestionar ${app.packageName}`}
                  title="Ver detalles o desinstalar en el Administrador de Aplicaciones"
                  className="p-1 text-raven-muted hover:text-raven-text rounded transition-colors cursor-pointer"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </PanelCard>
  );
}
