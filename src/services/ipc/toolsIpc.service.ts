import type {
  DeviceRebootMode,
  FastbootRebootTarget,
  FastbootSnapshot,
  IpcResult,
  JunkCleanResult,
  LogcatDumpResult,
  MediaRescueScanResult,
  SettingsTarget,
  ToolActionResult,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const toolsIpcService = {
  async openSettings(
    target: SettingsTarget,
    serial?: string
  ): Promise<IpcResult<ToolActionResult>> {
    return invokeIpcCommand<ToolActionResult>("open_device_settings", {
      target,
      serial,
    });
  },

  async rebootDevice(
    mode: DeviceRebootMode,
    serial?: string
  ): Promise<IpcResult<ToolActionResult>> {
    return invokeIpcCommand<ToolActionResult>("reboot_device_mode", {
      mode,
      serial,
    });
  },

  async toggleScreenLock(serial?: string): Promise<IpcResult<ToolActionResult>> {
    return invokeIpcCommand<ToolActionResult>("toggle_device_screen_lock", {
      serial,
    });
  },

  async getLogcat(
    lines = 250,
    serial?: string
  ): Promise<IpcResult<LogcatDumpResult>> {
    return invokeIpcCommand<LogcatDumpResult>("get_device_logcat", {
      lines,
      serial,
    });
  },

  async optimizeMemory(serial?: string): Promise<IpcResult<ToolActionResult>> {
    return invokeIpcCommand<ToolActionResult>("optimize_device_memory", {
      serial,
    });
  },

  async scanMediaRescue(serial?: string): Promise<IpcResult<MediaRescueScanResult>> {
    return invokeIpcCommand<MediaRescueScanResult>("scan_device_media_rescue", {
      serial,
    });
  },

  async cleanJunkFiles(serial?: string): Promise<IpcResult<JunkCleanResult>> {
    return invokeIpcCommand<JunkCleanResult>("clean_device_junk_files", {
      serial,
    });
  },

  async scanFastbootDevices(): Promise<IpcResult<FastbootSnapshot>> {
    return invokeIpcCommand<FastbootSnapshot>("scan_fastboot_devices");
  },

  async rebootFastbootDevice(
    serial: string,
    target: FastbootRebootTarget,
  ): Promise<IpcResult<ToolActionResult>> {
    return invokeIpcCommand<ToolActionResult>("reboot_fastboot_device", {
      serial,
      target,
    });
  },
};
