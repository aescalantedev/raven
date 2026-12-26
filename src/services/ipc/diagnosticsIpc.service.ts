import type {
  DeviceMediaSessionSnapshot,
  DeviceNotificationsSnapshot,
  HardwareTogglesState,
  IpcResult,
  MediaControlAction,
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

  async getMediaSession(
    serial?: string | null,
  ): Promise<IpcResult<DeviceMediaSessionSnapshot>> {
    return invokeIpcCommand<DeviceMediaSessionSnapshot>(
      "get_device_media_session",
      {
        serial: serial ?? null,
      },
    );
  },

  async dispatchMediaAction(
    action: MediaControlAction,
    serial?: string | null,
  ): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("dispatch_device_media_action", {
      action,
      serial: serial ?? null,
    });
  },

  async getHardwareTogglesState(
    serial?: string | null,
  ): Promise<IpcResult<HardwareTogglesState>> {
    return invokeIpcCommand<HardwareTogglesState>(
      "get_hardware_toggles_state",
      {
        serial: serial ?? null,
      },
    );
  },
};
