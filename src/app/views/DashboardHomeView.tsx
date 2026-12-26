import { useCallback, useEffect, useState } from "react";
import { DeviceHeroWidget } from "../../features/device/components/DeviceHeroWidget";
import { QuickActionPills } from "../../features/device/components/QuickActionPills";
import { QuickHardwareToggles } from "../../features/device/components/QuickHardwareToggles";
import type { UseAdbDevicesState } from "../../features/device/hooks/useAdbDevices";
import { ActivityTimelineWidget } from "../../features/system/components/ActivityTimelineWidget";
import { MediaPlaybackWidget } from "../../features/system/components/MediaPlaybackWidget";
import { MobileNotificationsWidget } from "../../features/system/components/MobileNotificationsWidget";
import { diagnosticsIpcService } from "../../services/ipc/diagnosticsIpc.service";
import type { SystemDiagnosticsSnapshot } from "../../services/ipc/contracts";
import type { NavigationModuleId } from "../../types/navigation.types";

interface DashboardHomeViewProps {
  adbState: UseAdbDevicesState;
  onSelectModule: (moduleId: NavigationModuleId) => void;
}

export function DashboardHomeView({
  adbState,
  onSelectModule,
}: DashboardHomeViewProps) {
  const { selectedListItem, deviceDetails } = adbState;
  const isAuthorized = Boolean(selectedListItem?.isAuthorized);
  const selectedSerial = selectedListItem?.serial ?? null;

  const [diagnostics, setDiagnostics] =
    useState<SystemDiagnosticsSnapshot | null>(null);
  const [activityRefreshKey, setActivityRefreshKey] = useState<string>("0");

  const fetchDiagnostics = useCallback(async () => {
    if (!selectedSerial || !isAuthorized) {
      setDiagnostics(null);
      return;
    }
    const res = await diagnosticsIpcService.getDeviceDiagnostics(selectedSerial);
    if (res.ok) {
      setDiagnostics(res.data);
    }
  }, [selectedSerial, isAuthorized]);

  useEffect(() => {
    void fetchDiagnostics();
  }, [fetchDiagnostics]);

  return (
    <div className="h-full w-full flex flex-col gap-3.5 min-h-0 min-w-0 overflow-y-auto raven-scroll pr-1 pb-3">
      {/* TIER 1 (Top Row): Device Hero Card (60%) + Spotify Connect (40%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch min-h-[195px] shrink-0">
        <div className="lg:col-span-7 flex">
          <DeviceHeroWidget
            selectedListItem={selectedListItem}
            deviceDetails={deviceDetails}
            diagnostics={diagnostics}
            onNavigateModule={onSelectModule}
          />
        </div>
        <div className="lg:col-span-5 flex">
          <MediaPlaybackWidget
            selectedSerial={selectedSerial}
            isDeviceAuthorized={isAuthorized}
            onActionCompleted={() => setActivityRefreshKey(String(Date.now()))}
          />
        </div>
      </div>

      {/* TIER 2 (Middle Row): 100% FULL-WIDTH BANNER OF 6 ACTION CARDS */}
      <div className="w-full shrink-0">
        <QuickActionPills
          selectedSerial={selectedSerial}
          onSelectModule={onSelectModule}
          isDeviceAuthorized={isAuthorized}
          onActionCompleted={() => setActivityRefreshKey(String(Date.now()))}
        />
      </div>

      {/* TIER 3 (Bottom Row): Mobile Notifications (60%) + Hardware Controls & Activity (40%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 flex-1 min-h-[290px]">
        {/* Left Column: Real ADB Mobile Notifications (read-only) */}
        <div className="lg:col-span-7 flex flex-col min-h-0">
          <MobileNotificationsWidget
            selectedSerial={selectedSerial}
            isDeviceAuthorized={isAuthorized}
          />
        </div>

        {/* Right Column: Hardware Toggles Grid + Activity Timeline */}
        <div className="lg:col-span-5 flex flex-col gap-3.5 min-h-0">
          <div className="shrink-0">
            <QuickHardwareToggles
              selectedSerial={selectedSerial}
              isDeviceAuthorized={isAuthorized}
              onActionCompleted={() => setActivityRefreshKey(String(Date.now()))}
            />
          </div>
          <div className="flex-1 min-h-0 flex flex-col">
            <ActivityTimelineWidget
              onNavigateModule={onSelectModule}
              refreshTrigger={`${selectedSerial ?? "none"}-${activityRefreshKey}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
