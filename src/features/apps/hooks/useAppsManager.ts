import { useCallback, useEffect, useMemo, useState } from "react";
import { appsIpcService } from "../../../services/ipc/appsIpc.service";
import type {
  AndroidPackageDetails,
  AndroidPackageSummary,
  UninstallMode,
} from "../../../services/ipc/contracts";

export type CategoryTab = "all" | "user" | "system" | "disabled";
export type SortOption = "name_asc" | "name_desc" | "pkg_asc";

export interface AppsBannerNotice {
  kind: "success" | "error" | "info";
  title: string;
  details?: string | null;
}

export function formatAppBytes(bytes: number | null | undefined): string {
  if (bytes == null || bytes <= 0) return "No disponible";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

interface UseAppsManagerOptions {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

export function useAppsManager({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
}: UseAppsManagerOptions) {
  const [packages, setPackages] = useState<AndroidPackageSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [categoryTab, setCategoryTab] = useState<CategoryTab>("user");
  const [sortOption, setSortOption] = useState<SortOption>("name_asc");

  const [selectedPkgName, setSelectedPkgName] = useState<string | null>(null);
  const [pkgDetails, setPkgDetails] = useState<AndroidPackageDetails | null>(
    null,
  );
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<AppsBannerNotice | null>(
    null,
  );

  const [selectedApkPath, setSelectedApkPath] = useState<string | null>(null);
  const [isInstallingApk, setIsInstallingApk] = useState<boolean>(false);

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
    const result = await appsIpcService.listPackages(selectedSerial);
    setIsLoadingList(false);

    if (result.ok) {
      setPackages(result.data);
    } else {
      setPackages([]);
      setListError(result.error.message);
    }
  }, [isDeviceAuthorized, selectedSerial]);

  useEffect(() => {
    setPackages([]);
    setSelectedPkgName(null);
    setPkgDetails(null);
    setUninstallConfirmTarget(null);
    setDisableConfirmTarget(null);
    setBannerNotice(null);
    void loadPackages();
  }, [loadPackages, selectedSerial]);

  const loadPackageDetails = useCallback(
    async (packageName: string) => {
      if (!selectedSerial || !isDeviceAuthorized) return;
      setIsLoadingDetails(true);
      setDetailsError(null);
      const result = await appsIpcService.getPackageDetails(
        packageName,
        selectedSerial,
      );
      setIsLoadingDetails(false);
      if (result.ok) {
        setPkgDetails(result.data);
      } else {
        setPkgDetails(null);
        setDetailsError(result.error.message);
      }
    },
    [isDeviceAuthorized, selectedSerial],
  );

  const handleSelectPackage = useCallback(
    (pkg: AndroidPackageSummary) => {
      setSelectedPkgName(pkg.packageName);
      setUninstallConfirmTarget(null);
      setDisableConfirmTarget(null);
      void loadPackageDetails(pkg.packageName);
    },
    [loadPackageDetails],
  );

  const counts = useMemo(() => {
    let user = 0;
    let system = 0;
    let disabled = 0;
    for (const pkg of packages) {
      if (pkg.category === "user") user += 1;
      else system += 1;
      if (!pkg.enabled) disabled += 1;
    }
    return { all: packages.length, user, system, disabled };
  }, [packages]);

  const filteredPackages = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = packages.filter((item) => {
      if (categoryTab === "user" && item.category !== "user") return false;
      if (categoryTab === "system" && item.category !== "system") return false;
      if (categoryTab === "disabled" && item.enabled) return false;
      if (!query) return true;
      return (
        item.displayName.toLowerCase().includes(query) ||
        item.packageName.toLowerCase().includes(query)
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
    () => packages.find((pkg) => pkg.packageName === selectedPkgName) ?? null,
    [packages, selectedPkgName],
  );

  const selectedApkFileName = useMemo(() => {
    if (!selectedApkPath) return null;
    const parts = selectedApkPath.split(/[\\/]/);
    return parts[parts.length - 1] || selectedApkPath;
  }, [selectedApkPath]);

  const handleLaunchPackage = useCallback(
    async (pkgName: string) => {
      if (!selectedSerial) return;
      setActionBusy(`launch:${pkgName}`);
      setBannerNotice(null);
      const result = await appsIpcService.launchPackage(pkgName, selectedSerial);
      setActionBusy(null);
      if (result.ok) {
        setBannerNotice({ kind: "success", title: result.data });
      } else {
        setBannerNotice({
          kind: "error",
          title: result.error.message,
          details: result.error.details,
        });
      }
    },
    [selectedSerial],
  );

  const handlePickApk = useCallback(async () => {
    const result = await appsIpcService.pickApkFile();
    if (result.ok && result.data) {
      setSelectedApkPath(result.data);
      setBannerNotice(null);
    }
  }, []);

  const handleInstallSelectedApk = useCallback(async () => {
    if (!selectedSerial || !selectedApkPath) return;
    setIsInstallingApk(true);
    setBannerNotice({
      kind: "info",
      title: `Instalando APK en ${deviceLabel ?? selectedSerial}...`,
      details: `Archivo: ${selectedApkPath}. Espera la confirmación real de ADB.`,
    });

    const result = await appsIpcService.installApk(
      selectedApkPath,
      selectedSerial,
    );
    setIsInstallingApk(false);

    if (result.ok) {
      setBannerNotice({
        kind: "success",
        title: result.data.message,
        details: `Tamaño: ${formatAppBytes(result.data.apkSizeBytes)}`,
      });
      setSelectedApkPath(null);
      await loadPackages();
    } else {
      setBannerNotice({
        kind: "error",
        title: result.error.message,
        details: result.error.details,
      });
    }
  }, [deviceLabel, loadPackages, selectedApkPath, selectedSerial]);

  const handleOpenUninstallDialog = useCallback(
    (pkg: AndroidPackageSummary) => {
      setSelectedPkgName(pkg.packageName);
      setDisableConfirmTarget(null);
      setUninstallMode(
        pkg.category === "system" ? "current_user_only" : "full",
      );
      setUninstallConfirmTarget(pkg);
      if (!pkgDetails || pkgDetails.packageName !== pkg.packageName) {
        void loadPackageDetails(pkg.packageName);
      }
    },
    [loadPackageDetails, pkgDetails],
  );

  const handleConfirmUninstall = useCallback(async () => {
    if (!selectedSerial || !uninstallConfirmTarget) return;
    const targetPkg = uninstallConfirmTarget.packageName;
    setActionBusy(`uninstall:${targetPkg}`);
    setBannerNotice(null);

    const result = await appsIpcService.uninstallPackage(
      targetPkg,
      uninstallMode,
      selectedSerial,
    );
    setActionBusy(null);

    if (result.ok) {
      setBannerNotice({ kind: "success", title: result.data.message });
      setUninstallConfirmTarget(null);
      setSelectedPkgName(null);
      setPkgDetails(null);
      await loadPackages();
    } else {
      setBannerNotice({
        kind: "error",
        title: result.error.message,
        details: result.error.details,
      });
    }
  }, [loadPackages, selectedSerial, uninstallConfirmTarget, uninstallMode]);

  const handleToggleEnabled = useCallback(
    async (pkg: AndroidPackageSummary, targetEnabled: boolean) => {
      if (!selectedSerial) return;
      setActionBusy(`toggle:${pkg.packageName}`);
      setBannerNotice(null);

      const result = await appsIpcService.setPackageEnabled(
        pkg.packageName,
        targetEnabled,
        selectedSerial,
      );
      setActionBusy(null);
      setDisableConfirmTarget(null);

      if (result.ok) {
        setBannerNotice({ kind: "success", title: result.data.message });
        await loadPackages();
        await loadPackageDetails(pkg.packageName);
      } else {
        setBannerNotice({
          kind: "error",
          title: result.error.message,
          details: result.error.details,
        });
      }
    },
    [loadPackageDetails, loadPackages, selectedSerial],
  );

  return {
    isLoadingList,
    listError,
    searchQuery,
    setSearchQuery,
    categoryTab,
    setCategoryTab,
    sortOption,
    setSortOption,
    selectedPkgName,
    pkgDetails,
    isLoadingDetails,
    detailsError,
    actionBusy,
    bannerNotice,
    setBannerNotice,
    selectedApkPath,
    setSelectedApkPath,
    selectedApkFileName,
    isInstallingApk,
    uninstallConfirmTarget,
    setUninstallConfirmTarget,
    uninstallMode,
    setUninstallMode,
    disableConfirmTarget,
    setDisableConfirmTarget,
    counts,
    filteredPackages,
    selectedSummary,
    loadPackages,
    handleSelectPackage,
    handleLaunchPackage,
    handlePickApk,
    handleInstallSelectedApk,
    handleOpenUninstallDialog,
    handleConfirmUninstall,
    handleToggleEnabled,
  };
}
