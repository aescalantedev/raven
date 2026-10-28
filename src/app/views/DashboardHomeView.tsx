import { InstalledAppsPanel } from "../../features/apps/components/InstalledAppsPanel";
import { MOCK_INSTALLED_APPS } from "../../features/apps/data/apps.mock";
import { DeviceOverviewCard } from "../../features/device/components/DeviceOverviewCard";
import { QuickToolsCard } from "../../features/device/components/QuickToolsCard";
import { QUICK_TOOLS_CATALOG } from "../../features/device/data/device.mock";
import type { UseAdbDevicesState } from "../../features/device/hooks/useAdbDevices";
import { ScreenControlPanel } from "../../features/scrcpy/components/ScreenControlPanel";
import {
  HARDWARE_CONTROL_BUTTONS,
  MOCK_SCREEN_MIRROR_CONFIG,
} from "../../features/scrcpy/data/scrcpy.mock";
import { RecentActivityPanel } from "../../features/system/components/RecentActivityPanel";
import { SystemResourcesPanel } from "../../features/system/components/SystemResourcesPanel";
import { MOCK_RECENT_ACTIVITY } from "../../features/system/data/system.mock";
import type { NavigationModuleId } from "../../types/navigation.types";

interface DashboardHomeViewProps {
  adbState: UseAdbDevicesState;
  onSelectModule: (moduleId: NavigationModuleId) => void;
}

export function DashboardHomeView({
  adbState,
  onSelectModule,
}: DashboardHomeViewProps) {
  const {
    adbStatus,
    devices,
    selectedListItem,
    deviceDetails,
    isInitialLoading,
    isLoadingDetails,
    lastError,
    selectDevice,
    refreshNow,
  } = adbState;

  return (
    <div className="grid grid-cols-12 gap-3.5 h-full w-full min-h-0 min-w-0">
      {/* Left column: Active Device Overview + Quick Tools */}
      <div className="col-span-4 flex flex-col gap-3.5 min-h-0 min-w-0">
        <DeviceOverviewCard
          adbStatus={adbStatus}
          devices={devices}
          selectedListItem={selectedListItem}
          deviceDetails={deviceDetails}
          isInitialLoading={isInitialLoading}
          isLoadingDetails={isLoadingDetails}
          lastError={lastError}
          onSelectDevice={selectDevice}
          onRefresh={refreshNow}
          onNavigateModule={onSelectModule}
        />
        <QuickToolsCard
          tools={QUICK_TOOLS_CATALOG}
          onSelectModule={onSelectModule}
        />
      </div>

      {/* Center column: Live Screen Control (scrcpy viewport) */}
      <div className="col-span-4 flex flex-col min-h-0 min-w-0">
        <ScreenControlPanel
          initialConfig={MOCK_SCREEN_MIRROR_CONFIG}
          hardwareButtons={HARDWARE_CONTROL_BUTTONS}
          selectedSerial={selectedListItem?.serial ?? null}
          isDeviceAuthorized={Boolean(selectedListItem?.isAuthorized)}
          onRequestExpand={() => onSelectModule("screen")}
        />
      </div>

      {/* Right column: Installed Apps + System Resources + Recent Activity */}
      <div className="col-span-4 flex flex-col gap-3.5 min-h-0 min-w-0">
        <InstalledAppsPanel
          apps={MOCK_INSTALLED_APPS}
          selectedSerial={selectedListItem?.serial ?? null}
          isDeviceAuthorized={Boolean(selectedListItem?.isAuthorized)}
          onOpenAppsManager={() => onSelectModule("apps")}
        />
        <SystemResourcesPanel
          batteryLevel={deviceDetails?.batteryLevel ?? null}
          isCharging={deviceDetails?.isCharging ?? null}
          isDeviceAuthorized={Boolean(selectedListItem?.isAuthorized)}
        />
        <RecentActivityPanel entries={MOCK_RECENT_ACTIVITY} />
      </div>
    </div>
  );
}
