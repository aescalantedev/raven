import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { AppsManagerView } from "../features/apps/components/AppsManagerView";
import { CameraView } from "../features/camera/components/CameraView";
import { CapturesGalleryView } from "../features/captures/components/CapturesGalleryView";
import { ConnectDeviceGateView } from "../features/device/components/ConnectDeviceGateView";
import { DeviceAndAdbConfigView } from "../features/device/components/DeviceAndAdbConfigView";
import { useAdbDevices } from "../features/device/hooks/useAdbDevices";
import { saveLastWirelessEndpoint } from "../features/device/models/wirelessPairing";
import { FileExplorerView } from "../features/files/components/FileExplorerView";
import { ScreenControlPanel } from "../features/scrcpy/components/ScreenControlPanel";
import { SettingsView } from "../features/settings/components/SettingsView";
import { AdbTerminalView } from "../features/terminal/components/AdbTerminalView";
import { DeviceToolsView } from "../features/tools/components/DeviceToolsView";
import {
  HARDWARE_CONTROL_BUTTONS,
  MOCK_SCREEN_MIRROR_CONFIG,
} from "../features/scrcpy/data/scrcpy.mock";
import { DashboardLayout } from "../layouts/DashboardLayout";
import type { BackendHealthStatus } from "../services/ipc/contracts";
import { systemIpcService } from "../services/ipc/systemIpc.service";
import {
  applyMaterialYouSeed,
  getSavedMaterialYouSeed,
} from "../core/theme/materialYouSeeds";
import type { NavigationModuleId } from "../types/navigation.types";
import { NAVIGATION_MODULES } from "./navigation";
import { DashboardHomeView } from "./views/DashboardHomeView";
import { ModulePlaceholderView } from "./views/ModulePlaceholderView";

export function App() {
  const [activeModuleId, setActiveModuleId] =
    useState<NavigationModuleId>("dashboard");
  const [offlineOverlayModule, setOfflineOverlayModule] = useState<
    "captures" | "settings" | null
  >(null);
  const [backendHealth, setBackendHealth] =
    useState<BackendHealthStatus | null>(null);
  const adbState = useAdbDevices();

  useEffect(() => {
    applyMaterialYouSeed(getSavedMaterialYouSeed());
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
  const activeAuthorizedDevice = adbState.isManuallyDisconnected
    ? null
    : adbState.selectedListItem?.isAuthorized
      ? adbState.selectedListItem
      : (adbState.devices.find((d) => d.isAuthorized) ?? null);
  const hasAuthorizedDevice = Boolean(activeAuthorizedDevice);

  useEffect(() => {
    if (
      !adbState.isManuallyDisconnected &&
      !adbState.selectedListItem &&
      activeAuthorizedDevice
    ) {
      void adbState.selectDevice(activeAuthorizedDevice.serial);
    }
  }, [
    adbState.isManuallyDisconnected,
    adbState.selectedListItem,
    activeAuthorizedDevice,
    adbState.selectDevice,
  ]);

  useEffect(() => {
    const serial = activeAuthorizedDevice?.serial;
    if (hasAuthorizedDevice) {
      setOfflineOverlayModule(null);
      if (serial && serial.includes(":")) {
        saveLastWirelessEndpoint(serial);
      }
    }
  }, [hasAuthorizedDevice, activeAuthorizedDevice?.serial]);

  if (!hasAuthorizedDevice) {
    if (offlineOverlayModule === "captures" || offlineOverlayModule === "settings") {
      return (
        <div className="h-screen w-screen overflow-hidden bg-m3-surface text-m3-on-surface flex flex-col">
          <header className="h-14 shrink-0 px-5 border-b border-m3-outline-variant/50 bg-m3-surface-container-low flex items-center justify-between">
            <button
              type="button"
              onClick={() => setOfflineOverlayModule(null)}
              className="px-3.5 py-1.5 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-[12px] font-medium text-m3-on-surface flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver a Conectar Dispositivo</span>
            </button>
            <span className="text-[12px] font-semibold text-m3-on-surface-variant">
              {offlineOverlayModule === "captures" ? "Galería de Capturas" : "Ajustes"}
            </span>
          </header>
          <main className="flex-1 min-h-0 p-4 overflow-hidden">
            {offlineOverlayModule === "captures" ? (
              <CapturesGalleryView
                selectedSerial={null}
                deviceLabel={null}
                isDeviceAuthorized={false}
              />
            ) : (
              <SettingsView adbState={adbState} backendHealth={backendHealth} />
            )}
          </main>
        </div>
      );
    }

    return (
      <ConnectDeviceGateView
        adbState={adbState}
        onOpenOfflineModule={(mod) => setOfflineOverlayModule(mod)}
      />
    );
  }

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

    if (activeModuleId === "device") {
      return <DeviceAndAdbConfigView adbState={adbState} />;
    }

    if (activeModuleId === "settings") {
      return <SettingsView adbState={adbState} backendHealth={backendHealth} />;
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
      onDisconnectDevice={adbState.disconnectCurrentDevice}
      onRefresh={adbState.refreshNow}
    >
      {renderMainContent()}
    </DashboardLayout>
  );
}

export default App;
