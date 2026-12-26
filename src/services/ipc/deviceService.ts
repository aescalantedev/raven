import type {
  AdbDeviceDetails,
  AdbDevicesSnapshot,
  AdbEnvironmentStatus,
  IpcResult,
  QrPairingPollResult,
  WirelessConnectionResult,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

/**
 * Centralized frontend service for all Android device and Wireless ADB operations.
 */
export const deviceService = {
  async getEnvironmentStatus(): Promise<IpcResult<AdbEnvironmentStatus>> {
    return invokeIpcCommand<AdbEnvironmentStatus>("get_adb_environment_status");
  },

  async setCustomAdbPath(customPath: string | null): Promise<IpcResult<AdbEnvironmentStatus>> {
    return invokeIpcCommand<AdbEnvironmentStatus>("set_adb_custom_path", {
      customPath,
    });
  },

  async listDevices(): Promise<IpcResult<AdbDevicesSnapshot>> {
    return invokeIpcCommand<AdbDevicesSnapshot>("list_adb_devices");
  },

  async selectDevice(serial: string | null): Promise<IpcResult<string | null>> {
    return invokeIpcCommand<string | null>("select_adb_device", {
      serial,
    });
  },

  async getDeviceDetails(serial?: string): Promise<IpcResult<AdbDeviceDetails>> {
    return invokeIpcCommand<AdbDeviceDetails>("get_adb_device_details", {
      serial: serial ?? null,
    });
  },

  async pairWirelessDevice(
    endpoint: string,
    pairingCode: string,
  ): Promise<IpcResult<WirelessConnectionResult>> {
    return invokeIpcCommand<WirelessConnectionResult>("pair_wireless_device", {
      endpoint,
      pairingCode,
    });
  },

  async connectWirelessDevice(
    endpoint: string,
  ): Promise<IpcResult<WirelessConnectionResult>> {
    return invokeIpcCommand<WirelessConnectionResult>("connect_wireless_device", {
      endpoint,
    });
  },

  async disconnectWirelessDevice(endpoint: string): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("disconnect_wireless_device", {
      endpoint,
    });
  },

  async pollQrPairingSession(
    serviceName: string,
    password: string,
  ): Promise<IpcResult<QrPairingPollResult>> {
    return invokeIpcCommand<QrPairingPollResult>("poll_qr_pairing_session", {
      serviceName,
      password,
    });
  },

  async sendKeyevent(
    keycode: number,
    serial?: string | null,
  ): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("send_adb_keyevent", {
      keycode,
      serial: serial ?? null,
    });
  },

  async executeSystemAction(
    action:
      | "expand_notifications"
      | "collapse_panels"
      | "wifi_on"
      | "wifi_off"
      | "bluetooth_on"
      | "bluetooth_off"
      | "dnd_on"
      | "dnd_off",
    serial?: string | null,
  ): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("execute_adb_system_action", {
      action,
      serial: serial ?? null,
    });
  },
};
