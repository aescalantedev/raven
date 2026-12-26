import type {
  DeviceNotificationsSnapshot,
  IpcResult,
  SystemDiagnosticsSnapshot,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const diagnosticsIpcService = {
  async getDeviceDiagnostics(
    serial?: string | null,
  ): Promise<IpcResult<SystemDiagnosticsSnapshot>> {
    return invokeIpcCommand<SystemDiagnosticsSnapshot>(
      "get_device_diagnostics",
      {
        serial: serial ?? null,
      },
    );
  },

  async getDeviceNotifications(
    serial?: string | null,
  ): Promise<IpcResult<DeviceNotificationsSnapshot>> {
    return invokeIpcCommand<DeviceNotificationsSnapshot>(
      "get_device_notifications",
      {
        serial: serial ?? null,
      },
    );
  },
};
