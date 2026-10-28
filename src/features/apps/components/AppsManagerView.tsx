import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  FolderOpen,
  Info,
  LayoutGrid,
  Loader2,
  Package,
  Play,
  Power,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppIconBadge } from "./AppIconBadge";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import { appsIpcService } from "../../../services/ipc/appsIpc.service";
import type {
  AndroidPackageDetails,
  AndroidPackageSummary,
  UninstallMode,
} from "../../../services/ipc/contracts";

interface AppsManagerViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

type CategoryTab = "all" | "user" | "system" | "disabled";
type SortOption = "name_asc" | "name_desc" | "pkg_asc";

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || bytes <= 0) return "No disponible";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function AppsManagerView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
}: AppsManagerViewProps) {
  const [packages, setPackages] = useState<AndroidPackageSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryTab, setCategoryTab] = useState<CategoryTab>("user");
  const [sortOption, setSortOption] = useState<SortOption>("name_asc");

  // Selected package and on-demand details
  const [selectedPkgName, setSelectedPkgName] = useState<string | null>(null);
  const [pkgDetails, setPkgDetails] = useState<AndroidPackageDetails | null>(
    null,
  );
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Action states (launch, install APK, uninstall, enable/disable)
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{
    kind: "success" | "error" | "info";
    title: string;
    details?: string | null;
  } | null>(null);

  // APK Installation state
  const [selectedApkPath, setSelectedApkPath] = useState<string | null>(null);
  const [isInstallingApk, setIsInstallingApk] = useState<boolean>(false);

  // Explicit confirmation states for destructive actions
  const [uninstallConfirmTarget, setUninstallConfirmTarget] =
    useState<AndroidPackageSummary | null>(null);
  const [uninstallMode, setUninstallMode] = useState<UninstallMode>("full");
  const [disableConfirmTarget, setDisableConfirmTarget] =
    useState<AndroidPackageSummary | null>(null);

  const loadPackages = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) {
      setPackages([]);
      setSelectedPkgName(null);
      setPkgDetails(null);
      setListError(null);
      return;
    }

    setIsLoadingList(true);
    setListError(null);
    const res = await appsIpcService.listPackages(selectedSerial);
    setIsLoadingList(false);

    if (res.ok) {
      setPackages(res.data);
    } else {
      setPackages([]);
      setListError(res.error.message);
    }
  }, [isDeviceAuthorized, selectedSerial]);

  // Invalidate previous device data immediately when selectedSerial changes
  useEffect(() => {
    setPackages([]);
    setSelectedPkgName(null);
    setPkgDetails(null);
    setUninstallConfirmTarget(null);
    setDisableConfirmTarget(null);
    setBannerNotice(null);
    void loadPackages();
  }, [loadPackages, selectedSerial]);

  // Fetch on-demand details when a package is selected
  const loadPackageDetails = useCallback(
    async (packageName: string) => {
      if (!selectedSerial || !isDeviceAuthorized) return;
      setIsLoadingDetails(true);
      setDetailsError(null);
      const res = await appsIpcService.getPackageDetails(
        packageName,
        selectedSerial,
      );
      setIsLoadingDetails(false);
      if (res.ok) {
        setPkgDetails(res.data);
      } else {
        setPkgDetails(null);
        setDetailsError(res.error.message);
      }
    },
    [isDeviceAuthorized, selectedSerial],
  );

  const handleSelectPackage = (pkg: AndroidPackageSummary) => {
    setSelectedPkgName(pkg.packageName);
    setUninstallConfirmTarget(null);
    setDisableConfirmTarget(null);
    void loadPackageDetails(pkg.packageName);
  };

  const counts = useMemo(() => {
    let user = 0;
    let system = 0;
    let disabled = 0;
    for (const p of packages) {
      if (p.category === "user") user += 1;
      else system += 1;
      if (!p.enabled) disabled += 1;
    }
    return {
      all: packages.length,
      user,
      system,
      disabled,
    };
  }, [packages]);

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = packages.filter((item) => {
      if (categoryTab === "user" && item.category !== "user") return false;
      if (categoryTab === "system" && item.category !== "system") return false;
      if (categoryTab === "disabled" && item.enabled) return false;
      if (!q) return true;
      return (
        item.displayName.toLowerCase().includes(q) ||
        item.packageName.toLowerCase().includes(q)
      );
    });

    return filtered.sort((a, b) => {
      if (sortOption === "name_asc") {
        return (
          a.displayName
            .toLowerCase()
            .localeCompare(b.displayName.toLowerCase()) ||
          a.packageName.localeCompare(b.packageName)
        );
      }
      if (sortOption === "name_desc") {
        return (
          b.displayName
            .toLowerCase()
            .localeCompare(a.displayName.toLowerCase()) ||
          b.packageName.localeCompare(a.packageName)
        );
      }
      return a.packageName.localeCompare(b.packageName);
    });
  }, [packages, searchQuery, categoryTab, sortOption]);

  const selectedSummary = useMemo(
    () => packages.find((p) => p.packageName === selectedPkgName) ?? null,
    [packages, selectedPkgName],
  );

  const handleLaunchPackage = async (pkgName: string) => {
    if (!selectedSerial) return;
    setActionBusy(`launch:${pkgName}`);
    setBannerNotice(null);
    const res = await appsIpcService.launchPackage(pkgName, selectedSerial);
    setActionBusy(null);
    if (res.ok) {
      setBannerNotice({
        kind: "success",
        title: res.data,
      });
    } else {
      setBannerNotice({
        kind: "error",
        title: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handlePickApk = async () => {
    const res = await appsIpcService.pickApkFile();
    if (res.ok && res.data) {
      setSelectedApkPath(res.data);
      setBannerNotice(null);
    }
  };

  const handleInstallSelectedApk = async () => {
    if (!selectedSerial || !selectedApkPath) return;
    setIsInstallingApk(true);
    setBannerNotice({
      kind: "info",
      title: `Instalando APK en ${deviceLabel ?? selectedSerial}...`,
      details: `Archivo: ${selectedApkPath}. Espera la confirmación real de ADB.`,
    });

    const res = await appsIpcService.installApk(
      selectedApkPath,
      selectedSerial,
    );
    setIsInstallingApk(false);

    if (res.ok) {
      setBannerNotice({
        kind: "success",
        title: res.data.message,
        details: `Tamaño: ${formatBytes(res.data.apkSizeBytes)}`,
      });
      setSelectedApkPath(null);
      await loadPackages();
    } else {
      setBannerNotice({
        kind: "error",
        title: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handleOpenUninstallDialog = (pkg: AndroidPackageSummary) => {
    setSelectedPkgName(pkg.packageName);
    setDisableConfirmTarget(null);
    setUninstallMode(
      pkg.category === "system" ? "current_user_only" : "full",
    );
    setUninstallConfirmTarget(pkg);
    if (!pkgDetails || pkgDetails.packageName !== pkg.packageName) {
      void loadPackageDetails(pkg.packageName);
    }
  };

  const handleConfirmUninstall = async () => {
    if (!selectedSerial || !uninstallConfirmTarget) return;
    const targetPkg = uninstallConfirmTarget.packageName;
    setActionBusy(`uninstall:${targetPkg}`);
    setBannerNotice(null);

    const res = await appsIpcService.uninstallPackage(
      targetPkg,
      uninstallMode,
      selectedSerial,
    );
    setActionBusy(null);

    if (res.ok) {
      setBannerNotice({
        kind: "success",
        title: res.data.message,
      });
      setUninstallConfirmTarget(null);
      setSelectedPkgName(null);
      setPkgDetails(null);
      await loadPackages();
    } else {
      setBannerNotice({
        kind: "error",
        title: res.error.message,
        details: res.error.details,
      });
    }
  };

  const handleToggleEnabled = async (
    pkg: AndroidPackageSummary,
    targetEnabled: boolean,
  ) => {
    if (!selectedSerial) return;
    setActionBusy(`toggle:${pkg.packageName}`);
    setBannerNotice(null);

    const res = await appsIpcService.setPackageEnabled(
      pkg.packageName,
      targetEnabled,
      selectedSerial,
    );
    setActionBusy(null);
    setDisableConfirmTarget(null);

    if (res.ok) {
      setBannerNotice({
        kind: "success",
        title: res.data.message,
      });
      await loadPackages();
      await loadPackageDetails(pkg.packageName);
    } else {
      setBannerNotice({
        kind: "error",
        title: res.error.message,
        details: res.error.details,
      });
    }
  };

  const selectedApkFileName = useMemo(() => {
    if (!selectedApkPath) return null;
    const parts = selectedApkPath.split(/[\\/]/);
    return parts[parts.length - 1] || selectedApkPath;
  }, [selectedApkPath]);

  return (
    <div className="grid grid-cols-12 gap-3.5 h-full w-full min-h-0 min-w-0">
      {/* Left Column (3 cols): Categories, APK Installer & Guidelines */}
      <div className="col-span-3 flex flex-col gap-3.5 min-h-0 min-w-0">
        <PanelCard
          title="Categorías de paquetes"
          icon={<LayoutGrid className="w-4 h-4" />}
          bodyClassName="flex flex-col gap-1.5"
        >
          {(
            [
              { id: "all", label: "Todas las aplicaciones", count: counts.all },
              {
                id: "user",
                label: "Instaladas por usuario",
                count: counts.user,
              },
              {
                id: "system",
                label: "Aplicaciones del sistema",
                count: counts.system,
              },
              {
                id: "disabled",
                label: "Deshabilitadas",
                count: counts.disabled,
              },
            ] as const
          ).map((tab) => {
            const active = categoryTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryTab(tab.id)}
                className={`w-full px-3 py-2 rounded-lg border text-left flex items-center justify-between transition-all cursor-pointer ${
                  active
                    ? "bg-raven-accent/15 border-raven-accent/60 text-raven-text font-semibold"
                    : "bg-raven-elevated/60 hover:bg-raven-elevated border-raven-border text-raven-muted hover:text-raven-text"
                }`}
              >
                <span className="text-[12px] truncate">{tab.label}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                    active
                      ? "bg-raven-accent text-white"
                      : "bg-raven-bg text-raven-muted"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </PanelCard>

        {/* APK Installer Panel */}
        <PanelCard
          title="Instalar APK desde PC"
          icon={<Upload className="w-4 h-4" />}
          bodyClassName="flex flex-col gap-2.5"
        >
          <p className="text-[11px] text-raven-muted leading-relaxed">
            Selecciona un paquete <span className="text-raven-text font-mono">.apk</span> desde tu ordenador para instalarlo directamente en{" "}
            <span className="text-raven-text font-medium">
              {deviceLabel ?? selectedSerial ?? "el dispositivo activo"}
            </span>
            .
          </p>

          <button
            type="button"
            onClick={() => void handlePickApk()}
            disabled={!selectedSerial || !isDeviceAuthorized || isInstallingApk}
            className="w-full py-2 px-3 rounded-lg bg-raven-elevated hover:bg-raven-elevated/80 border border-raven-border hover:border-raven-accent/50 disabled:opacity-45 text-[11.5px] font-medium text-raven-text flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-raven-accent" />
            <span>Seleccionar archivo .APK...</span>
          </button>

          {selectedApkPath ? (
            <div className="p-2.5 rounded-lg bg-raven-bg/80 border border-raven-border space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-raven-text truncate">
                    {selectedApkFileName}
                  </div>
                  <div className="text-[10px] text-raven-muted truncate font-mono mt-0.5">
                    {selectedApkPath}
                  </div>
                </div>
                {!isInstallingApk ? (
                  <button
                    type="button"
                    onClick={() => setSelectedApkPath(null)}
                    className="text-raven-muted hover:text-raven-text p-0.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => void handleInstallSelectedApk()}
                disabled={isInstallingApk || !selectedSerial || !isDeviceAuthorized}
                className="w-full py-1.5 px-3 rounded-md bg-raven-accent hover:bg-raven-accent-hover disabled:opacity-50 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {isInstallingApk ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Instalando en Android...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    <span>Confirmar e instalar APK</span>
                  </>
                )}
              </button>
            </div>
          ) : null}

          <div className="p-2 rounded-lg bg-raven-bg/50 border border-raven-border/60 text-[10.5px] text-raven-muted leading-relaxed">
            Nota: Se validan arquitectura ABI, versión mínima de SDK y certificados de firma. Los conjuntos de APK divididos (<span className="font-mono">.apks</span> / <span className="font-mono">.xapk</span>) se informarán si requieren instalación multi-sesión.
          </div>
        </PanelCard>
      </div>

      {/* Center Column (5 cols): Searchable & Sortable Package List */}
      <div className="col-span-5 flex flex-col min-h-0 min-w-0">
        <PanelCard
          title="Paquetes en el dispositivo"
          icon={<Package className="w-4 h-4" />}
          headerRight={
            <div className="flex items-center gap-2">
              <StatusBadge
                label={
                  selectedSerial && isDeviceAuthorized
                    ? `${filteredPackages.length} paquetes`
                    : "Sin dispositivo"
                }
                variant={
                  selectedSerial && isDeviceAuthorized ? "accent" : "neutral"
                }
                size="xs"
              />
              <button
                type="button"
                onClick={() => void loadPackages()}
                disabled={!selectedSerial || !isDeviceAuthorized || isLoadingList}
                title="Actualizar lista de paquetes"
                className="p-1.5 rounded-md bg-raven-elevated border border-raven-border hover:border-raven-accent/50 text-raven-muted hover:text-raven-text disabled:opacity-40 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingList ? "animate-spin text-raven-accent" : ""}`}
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
              <Search className="w-3.5 h-3.5 text-raven-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre o identificador (ej. com.whatsapp)..."
                className="w-full bg-raven-bg/70 border border-raven-border focus:border-raven-accent rounded-lg pl-8 pr-2.5 py-1.5 text-[11.5px] text-raven-text placeholder:text-raven-muted/75 focus:outline-none transition-colors"
              />
            </div>

            <div className="relative shrink-0 flex items-center">
              <ArrowUpDown className="w-3 h-3 text-raven-muted absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Ordenar paquetes"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="appearance-none bg-raven-elevated border border-raven-border hover:border-raven-accent/40 rounded-lg pl-7 pr-3 py-1.5 text-[11px] text-raven-text font-medium focus:outline-none focus:border-raven-accent cursor-pointer"
              >
                <option value="name_asc" className="bg-raven-surface">
                  Nombre (A-Z)
                </option>
                <option value="name_desc" className="bg-raven-surface">
                  Nombre (Z-A)
                </option>
                <option value="pkg_asc" className="bg-raven-surface">
                  Paquete (A-Z)
                </option>
              </select>
            </div>
          </div>

          {/* Feedback banner */}
          {bannerNotice ? (
            <div
              className={`p-2.5 rounded-lg border flex items-start justify-between gap-2 text-[11px] shrink-0 ${
                bannerNotice.kind === "success"
                  ? "bg-raven-success/10 border-raven-success/35 text-raven-success"
                  : bannerNotice.kind === "error"
                    ? "bg-raven-danger/10 border-raven-danger/35 text-raven-danger"
                    : "bg-raven-accent/10 border-raven-accent/35 text-raven-text"
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {bannerNotice.kind === "success" ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : bannerNotice.kind === "error" ? (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <Loader2 className="w-4 h-4 shrink-0 mt-0.5 animate-spin text-raven-accent" />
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
                onClick={() => setBannerNotice(null)}
                className="opacity-75 hover:opacity-100 p-0.5 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : null}

          {/* Package Rows */}
          <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-raven-border/60 pr-1">
            {!selectedSerial || !isDeviceAuthorized ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2 text-raven-muted">
                <Package className="w-8 h-8 text-raven-muted/50" />
                <p className="text-xs font-medium text-raven-text">
                  Ningún dispositivo autorizado seleccionado
                </p>
                <p className="text-[11px] max-w-xs">
                  Selecciona un dispositivo Android conectado en la barra superior para consultar y administrar sus aplicaciones reales.
                </p>
              </div>
            ) : isLoadingList ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2.5 text-raven-muted">
                <Loader2 className="w-6 h-6 text-raven-accent animate-spin" />
                <p className="text-xs">
                  Consultando paquetes instalados mediante ADB...
                </p>
              </div>
            ) : listError ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2.5">
                <AlertCircle className="w-6 h-6 text-raven-danger" />
                <p className="text-xs text-raven-danger font-medium">
                  {listError}
                </p>
                <button
                  type="button"
                  onClick={() => void loadPackages()}
                  className="px-3 py-1.5 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent text-xs text-raven-text cursor-pointer"
                >
                  Reintentar
                </button>
              </div>
            ) : filteredPackages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-xs text-raven-muted">
                No se encontraron paquetes para la búsqueda o categoría seleccionada.
              </div>
            ) : (
              filteredPackages.map((pkg) => {
                const isSelected = pkg.packageName === selectedPkgName;
                const isLaunching = actionBusy === `launch:${pkg.packageName}`;
                return (
                  <div
                    key={pkg.packageName}
                    onClick={() => handleSelectPackage(pkg)}
                    className={`flex items-center justify-between gap-2.5 py-2.5 px-2 rounded-lg transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-raven-accent/15 border border-raven-accent/40"
                        : "hover:bg-raven-elevated/50"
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
                          <span className="text-[12px] font-semibold text-raven-text truncate">
                            {pkg.displayName}
                          </span>
                          {!pkg.enabled ? (
                            <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-raven-warning/15 text-raven-warning border border-raven-warning/30 shrink-0">
                              Deshabilitada
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[10.5px] text-raven-muted font-mono truncate mt-0.5">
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
                        onClick={() => void handleLaunchPackage(pkg.packageName)}
                        className="px-2.5 py-1 rounded-md bg-raven-elevated hover:bg-raven-accent hover:text-white border border-raven-border hover:border-raven-accent text-[11px] font-medium text-raven-text transition-colors cursor-pointer disabled:opacity-40"
                      >
                        {isLaunching ? "..." : "Abrir"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenUninstallDialog(pkg)}
                        title="Desinstalar paquete"
                        className="p-1.5 rounded-md bg-raven-elevated hover:bg-raven-danger/20 border border-raven-border hover:border-raven-danger/50 text-raven-muted hover:text-raven-danger transition-colors cursor-pointer"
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

      {/* Right Column (4 cols): Package Inspector & Destructive Action Confirmations */}
      <div className="col-span-4 flex flex-col gap-3.5 min-h-0 min-w-0">
        <PanelCard
          title="Detalles e inspección del paquete"
          icon={<Info className="w-4 h-4" />}
          className="h-full min-h-0"
          bodyClassName="flex flex-col min-h-0 overflow-y-auto raven-scroll gap-3"
        >
          {!selectedSummary ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 gap-2 text-raven-muted">
              <Info className="w-7 h-7 text-raven-muted/50" />
              <p className="text-xs font-medium text-raven-text">
                Selecciona una aplicación de la lista
              </p>
              <p className="text-[11px]">
                Haz clic en cualquier paquete para consultar bajo demanda su versión, ruta de instalación, tamaño de APK y acciones disponibles.
              </p>
            </div>
          ) : (
            <>
              {/* Header summary */}
              <div className="p-3 rounded-xl bg-raven-bg/75 border border-raven-border flex items-start gap-3">
                <AppIconBadge
                  packageName={selectedSummary.packageName}
                  displayName={selectedSummary.displayName}
                  brandHint={selectedSummary.brandHint}
                  selectedSerial={selectedSerial}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-raven-text truncate">
                    {selectedSummary.displayName}
                  </div>
                  <div className="text-[11px] font-mono text-raven-muted break-all mt-0.5">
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
                        selectedSummary.category === "user"
                          ? "accent"
                          : "neutral"
                      }
                      size="xs"
                    />
                    <StatusBadge
                      label={
                        (pkgDetails?.enabled ?? selectedSummary.enabled)
                          ? "Habilitada"
                          : "Deshabilitada"
                      }
                      variant={
                        (pkgDetails?.enabled ?? selectedSummary.enabled)
                          ? "success"
                          : "warning"
                      }
                      size="xs"
                    />
                  </div>
                </div>
              </div>

              {/* Explicit Uninstall Confirmation Card */}
              {uninstallConfirmTarget?.packageName ===
              selectedSummary.packageName ? (
                <div className="p-3 rounded-xl bg-raven-danger/10 border border-raven-danger/40 space-y-2.5">
                  <div className="flex items-center gap-2 text-raven-danger font-semibold text-xs">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Confirmar desinstalación</span>
                  </div>
                  <p className="text-[11px] text-raven-text leading-relaxed">
                    Vas a desinstalar el paquete{" "}
                    <span className="font-mono font-semibold">
                      {uninstallConfirmTarget.packageName}
                    </span>{" "}
                    en el dispositivo{" "}
                    <span className="font-semibold">
                      {deviceLabel ?? selectedSerial}
                    </span>
                    .
                  </p>

                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-start gap-2 p-2 rounded-lg bg-raven-bg/80 border border-raven-border cursor-pointer">
                      <input
                        type="radio"
                        name="uninstallMode"
                        checked={uninstallMode === "full"}
                        onChange={() => setUninstallMode("full")}
                        className="mt-0.5 accent-raven-accent"
                      />
                      <div className="text-[11px]">
                        <div className="font-semibold text-raven-text">
                          Desinstalación estándar
                        </div>
                        <div className="text-raven-muted text-[10px]">
                          Elimina completamente una aplicación instalada por el usuario (o desinstala actualizaciones de una app del sistema).
                        </div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2 p-2 rounded-lg bg-raven-bg/80 border border-raven-border cursor-pointer">
                      <input
                        type="radio"
                        name="uninstallMode"
                        checked={uninstallMode === "current_user_only"}
                        onChange={() => setUninstallMode("current_user_only")}
                        className="mt-0.5 accent-raven-accent"
                      />
                      <div className="text-[11px]">
                        <div className="font-semibold text-raven-text">
                          Desinstalar para el usuario actual (User 0)
                        </div>
                        <div className="text-raven-muted text-[10px]">
                          Compatible con paquetes del sistema sin root. Nota: no borra físicamente la partición del sistema.
                        </div>
                      </div>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setUninstallConfirmTarget(null)}
                      className="px-2.5 py-1 rounded-md bg-raven-elevated border border-raven-border text-[11px] text-raven-text cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => void handleConfirmUninstall()}
                      className="px-3 py-1 rounded-md bg-raven-danger hover:bg-raven-danger/90 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {actionBusy?.startsWith("uninstall:")
                        ? "Desinstalando..."
                        : "Confirmar desinstalación"}
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Explicit Disable Confirmation Card */}
              {disableConfirmTarget?.packageName ===
              selectedSummary.packageName ? (
                <div className="p-3 rounded-xl bg-raven-warning/10 border border-raven-warning/40 space-y-2">
                  <div className="flex items-center gap-2 text-raven-warning font-semibold text-xs">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Confirmar deshabilitación del paquete</span>
                  </div>
                  <p className="text-[11px] text-raven-text leading-relaxed">
                    ¿Deseas deshabilitar{" "}
                    <span className="font-mono font-semibold">
                      {disableConfirmTarget.packageName}
                    </span>{" "}
                    en{" "}
                    <span className="font-semibold">
                      {deviceLabel ?? selectedSerial}
                    </span>
                    ? Deshabilitar componentes del sistema puede afectar a funciones dependientes del dispositivo.
                  </p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDisableConfirmTarget(null)}
                      className="px-2.5 py-1 rounded-md bg-raven-elevated border border-raven-border text-[11px] text-raven-text cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() =>
                        void handleToggleEnabled(disableConfirmTarget, false)
                      }
                      className="px-3 py-1 rounded-md bg-raven-warning text-black text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Confirmar deshabilitación
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Quick package actions */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={
                    actionBusy !== null ||
                    !(pkgDetails?.enabled ?? selectedSummary.enabled)
                  }
                  onClick={() =>
                    void handleLaunchPackage(selectedSummary.packageName)
                  }
                  className="py-1.5 px-2.5 rounded-lg bg-raven-accent hover:bg-raven-accent-hover disabled:opacity-40 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Abrir</span>
                </button>

                {(pkgDetails?.enabled ?? selectedSummary.enabled) ? (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => setDisableConfirmTarget(selectedSummary)}
                    className="py-1.5 px-2.5 rounded-lg bg-raven-elevated hover:border-raven-warning/60 border border-raven-border text-[11px] font-medium text-raven-text flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5 text-raven-warning" />
                    <span>Deshabilitar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() =>
                      void handleToggleEnabled(selectedSummary, true)
                    }
                    className="py-1.5 px-2.5 rounded-lg bg-raven-elevated hover:border-raven-success/60 border border-raven-border text-[11px] font-medium text-raven-text flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Power className="w-3.5 h-3.5 text-raven-success" />
                    <span>Habilitar</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => handleOpenUninstallDialog(selectedSummary)}
                  className="py-1.5 px-2.5 rounded-lg bg-raven-danger/15 hover:bg-raven-danger/25 border border-raven-danger/40 text-raven-danger text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Desinstalar</span>
                </button>
              </div>

              {/* On-demand metadata fields */}
              {isLoadingDetails ? (
                <div className="p-6 flex flex-col items-center justify-center gap-2 text-raven-muted">
                  <Loader2 className="w-5 h-5 text-raven-accent animate-spin" />
                  <span className="text-[11px]">
                    Consultando dumpsys package...
                  </span>
                </div>
              ) : detailsError ? (
                <div className="p-3 rounded-lg bg-raven-danger/10 border border-raven-danger/30 text-[11px] text-raven-danger">
                  {detailsError}
                </div>
              ) : pkgDetails ? (
                <div className="space-y-2 text-[11.5px]">
                  <div className="p-2.5 rounded-lg bg-raven-bg/60 border border-raven-border/70 grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[10px] text-raven-muted">Versión</div>
                      <div className="font-medium text-raven-text truncate">
                        {pkgDetails.versionName ?? "No disponible"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-raven-muted">
                        Version Code
                      </div>
                      <div className="font-mono text-raven-text truncate">
                        {pkgDetails.versionCode ?? "No disponible"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-raven-muted">
                        Tamaño base APK
                      </div>
                      <div className="font-medium text-raven-text">
                        {formatBytes(pkgDetails.apkSizeBytes)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-raven-muted">
                        Origen de nombre
                      </div>
                      <div className="text-raven-text">
                        {selectedSummary.isInferredName
                          ? "Derivado del ID"
                          : "Nombre conocido"}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-raven-bg/60 border border-raven-border/70 space-y-1.5">
                    <div>
                      <div className="text-[10px] text-raven-muted">
                        Actividad de inicio (Launcher)
                      </div>
                      <div className="font-mono text-[10.5px] text-raven-text break-all">
                        {pkgDetails.launcherActivity ??
                          "Sin actividad LAUNCHER pública"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-raven-muted">
                        Ruta de instalación (codePath)
                      </div>
                      <div className="font-mono text-[10.5px] text-raven-text break-all">
                        {pkgDetails.apkPath ??
                          selectedSummary.apkPath ??
                          "No disponible"}
                      </div>
                    </div>
                    {pkgDetails.dataDir ? (
                      <div>
                        <div className="text-[10px] text-raven-muted">
                          Directorio de datos
                        </div>
                        <div className="font-mono text-[10.5px] text-raven-text break-all">
                          {pkgDetails.dataDir}
                        </div>
                      </div>
                    ) : null}
                    {pkgDetails.lastUpdateTime ? (
                      <div>
                        <div className="text-[10px] text-raven-muted">
                          Última actualización
                        </div>
                        <div className="text-[10.5px] text-raven-text">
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
    </div>
  );
}
