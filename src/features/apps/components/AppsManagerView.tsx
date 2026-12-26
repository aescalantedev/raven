import { useAppsManager } from "../hooks/useAppsManager";
import { AppDetailsPane } from "./AppDetailsPane";
import { AppsListPane } from "./AppsListPane";
import { AppsSidebarPane } from "./AppsSidebarPane";

interface AppsManagerViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

export function AppsManagerView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
}: AppsManagerViewProps) {
  const apps = useAppsManager({
    selectedSerial,
    deviceLabel,
    isDeviceAuthorized,
  });

  const canUseDevice = Boolean(selectedSerial && isDeviceAuthorized);

  return (
    <div className="grid grid-cols-12 gap-3.5 h-full w-full min-h-0 min-w-0">
      <AppsSidebarPane
        counts={apps.counts}
        categoryTab={apps.categoryTab}
        onSelectCategory={apps.setCategoryTab}
        deviceLabel={deviceLabel}
        selectedSerial={selectedSerial}
        canInstall={canUseDevice}
        selectedApkPath={apps.selectedApkPath}
        selectedApkFileName={apps.selectedApkFileName}
        isInstallingApk={apps.isInstallingApk}
        onPickApk={() => void apps.handlePickApk()}
        onClearApk={() => apps.setSelectedApkPath(null)}
        onInstallApk={() => void apps.handleInstallSelectedApk()}
      />

      <AppsListPane
        selectedSerial={selectedSerial}
        isDeviceAuthorized={isDeviceAuthorized}
        filteredPackages={apps.filteredPackages}
        isLoadingList={apps.isLoadingList}
        listError={apps.listError}
        searchQuery={apps.searchQuery}
        onChangeSearch={apps.setSearchQuery}
        sortOption={apps.sortOption}
        onChangeSort={apps.setSortOption}
        selectedPkgName={apps.selectedPkgName}
        actionBusy={apps.actionBusy}
        bannerNotice={apps.bannerNotice}
        onDismissBanner={() => apps.setBannerNotice(null)}
        onRefresh={() => void apps.loadPackages()}
        onSelectPackage={apps.handleSelectPackage}
        onLaunchPackage={(pkgName) => void apps.handleLaunchPackage(pkgName)}
        onOpenUninstall={apps.handleOpenUninstallDialog}
      />

      <AppDetailsPane
        selectedSerial={selectedSerial}
        deviceLabel={deviceLabel}
        selectedSummary={apps.selectedSummary}
        pkgDetails={apps.pkgDetails}
        isLoadingDetails={apps.isLoadingDetails}
        detailsError={apps.detailsError}
        actionBusy={apps.actionBusy}
        uninstallConfirmTarget={apps.uninstallConfirmTarget}
        uninstallMode={apps.uninstallMode}
        disableConfirmTarget={apps.disableConfirmTarget}
        onChangeUninstallMode={apps.setUninstallMode}
        onCancelUninstall={() => apps.setUninstallConfirmTarget(null)}
        onConfirmUninstall={() => void apps.handleConfirmUninstall()}
        onOpenUninstall={apps.handleOpenUninstallDialog}
        onRequestDisable={apps.setDisableConfirmTarget}
        onCancelDisable={() => apps.setDisableConfirmTarget(null)}
        onToggleEnabled={(pkg, enabled) =>
          void apps.handleToggleEnabled(pkg, enabled)
        }
        onLaunchPackage={(pkgName) => void apps.handleLaunchPackage(pkgName)}
      />
    </div>
  );
}
