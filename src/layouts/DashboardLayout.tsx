import { useState, type ReactNode } from "react";
import type {
  AdbDeviceDetails,
  AdbDeviceListItem,
  AdbEnvironmentStatus,
  IpcError,
} from "../services/ipc/contracts";
import type { NavigationModuleId, NavigationModuleItem } from "../types/navigation.types";
import { Sidebar } from "./components/Sidebar";
import { TopHeader } from "./components/TopHeader";

interface DashboardLayoutProps {
  modules: NavigationModuleItem[];
  activeModuleId: NavigationModuleId;
  onSelectModule: (id: NavigationModuleId) => void;
  adbStatus: AdbEnvironmentStatus | null;
  devices: AdbDeviceListItem[];
  selectedListItem: AdbDeviceListItem | null;
  deviceDetails: AdbDeviceDetails | null;
  isUpdating: boolean;
  lastError: IpcError | null;
  onSelectDevice: (serial: string | null) => Promise<void>;
  onDisconnectDevice: () => Promise<void>;
  onRefresh: () => Promise<void>;
  children: ReactNode;
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = "raven_sidebar_collapsed";

export function DashboardLayout({
  modules,
  activeModuleId,
  onSelectModule,
  adbStatus,
  devices,
  selectedListItem,
  deviceDetails,
  isUpdating,
  lastError,
  onSelectDevice,
  onDisconnectDevice,
  onRefresh,
  children,
}: DashboardLayoutProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const handleToggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage exceptions
      }
      return next;
    });
  };

  const currentModule =
    modules.find((m) => m.id === activeModuleId) ?? modules[0];

  return (
    <div className="h-screen w-screen overflow-hidden bg-raven-bg text-raven-text flex min-h-0 min-w-0">
      <Sidebar
        modules={modules}
        activeModule={activeModuleId}
        onSelectModule={onSelectModule}
        adbStatus={adbStatus}
        connectedDevicesCount={devices.length}
        hasAuthorizedDevice={Boolean(selectedListItem?.isAuthorized)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
      />

      <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
        <TopHeader
          currentModule={currentModule}
          adbStatus={adbStatus}
          devices={devices}
          selectedListItem={selectedListItem}
          deviceDetails={deviceDetails}
          isUpdating={isUpdating}
          lastError={lastError}
          onSelectDevice={onSelectDevice}
          onDisconnectDevice={onDisconnectDevice}
          onRefresh={onRefresh}
          onSelectModule={onSelectModule}
        />

        <main className="flex-1 min-h-0 min-w-0 p-4 overflow-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
