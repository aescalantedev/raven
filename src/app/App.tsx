import { useEffect, useState } from "react";
import { AppsManagerView } from "../features/apps/components/AppsManagerView";
import { CameraView } from "../features/camera/components/CameraView";
import { CapturesGalleryView } from "../features/captures/components/CapturesGalleryView";
import { DeviceAndAdbConfigView } from "../features/device/components/DeviceAndAdbConfigView";
import { useAdbDevices } from "../features/device/hooks/useAdbDevices";
import { FileExplorerView } from "../features/files/components/FileExplorerView";
import { ScreenControlPanel } from "../features/scrcpy/components/ScreenControlPanel";
import { AdbTerminalView } from "../features/terminal/components/AdbTerminalView";
import { DeviceToolsView } from "../features/tools/components/DeviceToolsView";
import {
  HARDWARE_CONTROL_BUTTONS,
  MOCK_SCREEN_MIRROR_CONFIG,
} from "../features/scrcpy/data/scrcpy.mock";
import { DashboardLayout } from "../layouts/DashboardLayout";
import type { BackendHealthStatus } from "../services/ipc/contracts";
import { systemIpcService } from "../services/ipc/systemIpc.service";
import type { NavigationModuleId } from "../types/navigation.types";
import { NAVIGATION_MODULES } from "./navigation";
import { DashboardHomeView } from "./views/DashboardHomeView";
import { ModulePlaceholderView } from "./views/ModulePlaceholderView";

export function App() {
  const [activeModuleId, setActiveModuleId] =
    useState<NavigationModuleId>("dashboard");
  const [backendHealth, setBackendHealth] =
    useState<BackendHealthStatus | null>(null);
  const adbState = useAdbDevices();

  useEffect(() => {
    let mounted = true;
    systemIpcService.getBackendHealth().then((result) => {
      if (mounted && result.ok) {
        setBackendHealth(result.data);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const currentModule =
    NAVIGATION_MODULES.find((item) => item.id === activeModuleId) ??
    NAVIGATION_MODULES[0];

  const isUpdating = adbState.isRefreshingList || adbState.isLoadingDetails;

  const deviceLabel =
    adbState.deviceDetails?.marketingName ??
    adbState.deviceDetails?.model ??
    adbState.selectedListItem?.modelHint ??
    adbState.selectedListItem?.serial ??
    null;

  const renderMainContent = () => {
    if (activeModuleId === "dashboard") {
      return (
        <DashboardHomeView
          adbState={adbState}
          onSelectModule={setActiveModuleId}
        />
      );
    }

    if (activeModuleId === "apps") {
      return (
        <AppsManagerView
          selectedSerial={adbState.selectedListItem?.serial ?? null}
          deviceLabel={deviceLabel}
          isDeviceAuthorized={Boolean(adbState.selectedListItem?.isAuthorized)}
        />
      );
    }

    if (activeModuleId === "files") {
      return (
        <FileExplorerView
          selectedSerial={adbState.selectedListItem?.serial ?? null}
          deviceLabel={deviceLabel}
          isDeviceAuthorized={Boolean(adbState.selectedListItem?.isAuthorized)}
        />
      );
    }

    if (activeModuleId === "captures") {
      return (
        <CapturesGalleryView
          selectedSerial={adbState.selectedListItem?.serial ?? null}
          deviceLabel={deviceLabel}
          isDeviceAuthorized={Boolean(adbState.selectedListItem?.isAuthorized)}
        />
      );
    }

    if (activeModuleId === "screen") {
      return (
        <div className="h-full w-full min-h-0 min-w-0 flex flex-col">
          <ScreenControlPanel
            initialConfig={MOCK_SCREEN_MIRROR_CONFIG}
            hardwareButtons={HARDWARE_CONTROL_BUTTONS}
            selectedSerial={adbState.selectedListItem?.serial ?? null}
            isDeviceAuthorized={Boolean(
              adbState.selectedListItem?.isAuthorized,
            )}
            expandedMode
          />
        </div>
      );
    }

    if (activeModuleId === "camera") {
      return (
        <CameraView
          selectedSerial={adbState.selectedListItem?.serial ?? null}
          deviceLabel={deviceLabel}
          isDeviceAuthorized={Boolean(adbState.selectedListItem?.isAuthorized)}
          onOpenGallery={() => setActiveModuleId("captures")}
        />
      );
    }

    if (activeModuleId === "terminal") {
      return (
        <AdbTerminalView
          selectedSerial={adbState.selectedListItem?.serial ?? null}
          deviceLabel={deviceLabel}
          isDeviceAuthorized={Boolean(adbState.selectedListItem?.isAuthorized)}
        />
      );
    }

    if (activeModuleId === "tools") {
      return (
        <DeviceToolsView
          selectedSerial={adbState.selectedListItem?.serial ?? null}
          deviceLabel={deviceLabel}
          isDeviceAuthorized={Boolean(adbState.selectedListItem?.isAuthorized)}
          onNavigateToFiles={() => setActiveModuleId("files")}
        />
      );
    }

    if (activeModuleId === "device" || activeModuleId === "settings") {
      return <DeviceAndAdbConfigView adbState={adbState} />;
    }

    return (
      <ModulePlaceholderView
        moduleItem={currentModule}
        backendHealth={backendHealth}
        onReturnDashboard={setActiveModuleId}
      />
    );
  };

  return (
    <DashboardLayout
      modules={NAVIGATION_MODULES}
      activeModuleId={activeModuleId}
      onSelectModule={setActiveModuleId}
      adbStatus={adbState.adbStatus}
      devices={adbState.devices}
      selectedListItem={adbState.selectedListItem}
      deviceDetails={adbState.deviceDetails}
      isUpdating={isUpdating}
      lastError={adbState.lastError}
      onSelectDevice={adbState.selectDevice}
      onRefresh={adbState.refreshNow}
    >
      {renderMainContent()}
    </DashboardLayout>
  );
}

export default App;
