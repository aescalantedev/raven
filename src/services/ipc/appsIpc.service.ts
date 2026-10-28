import type {
  AndroidPackageDetails,
  AndroidPackageSummary,
  ApkInstallResult,
  IpcResult,
  PackageStateChangeResult,
  UninstallMode,
  UninstallPackageResult,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

/**
 * Centralized frontend IPC service for the Android Application Manager.
 */
export const appsIpcService = {
  async listPackages(
    serial?: string | null,
  ): Promise<IpcResult<AndroidPackageSummary[]>> {
    return invokeIpcCommand<AndroidPackageSummary[]>("list_device_packages", {
      serial: serial ?? null,
    });
  },

  async getPackageDetails(
    packageName: string,
    serial?: string | null,
  ): Promise<IpcResult<AndroidPackageDetails>> {
    return invokeIpcCommand<AndroidPackageDetails>(
      "get_device_package_details",
      {
        packageName,
        serial: serial ?? null,
      },
    );
  },

  async getPackageIcon(
    packageName: string,
    serial?: string | null,
  ): Promise<IpcResult<string | null>> {
    return invokeIpcCommand<string | null>("get_device_package_icon", {
      packageName,
      serial: serial ?? null,
    });
  },

  async launchPackage(
    packageName: string,
    serial?: string | null,
  ): Promise<IpcResult<string>> {
    return invokeIpcCommand<string>("launch_device_package", {
      packageName,
      serial: serial ?? null,
    });
  },

  async pickApkFile(): Promise<IpcResult<string | null>> {
    return invokeIpcCommand<string | null>("pick_apk_file");
  },

  async installApk(
    apkPath: string,
    serial?: string | null,
  ): Promise<IpcResult<ApkInstallResult>> {
    return invokeIpcCommand<ApkInstallResult>("install_device_apk", {
      apkPath,
      serial: serial ?? null,
    });
  },

  async uninstallPackage(
    packageName: string,
    mode: UninstallMode,
    serial?: string | null,
  ): Promise<IpcResult<UninstallPackageResult>> {
    return invokeIpcCommand<UninstallPackageResult>(
      "uninstall_device_package",
      {
        packageName,
        mode,
        serial: serial ?? null,
      },
    );
  },

  async setPackageEnabled(
    packageName: string,
    enabled: boolean,
    serial?: string | null,
  ): Promise<IpcResult<PackageStateChangeResult>> {
    return invokeIpcCommand<PackageStateChangeResult>(
      "set_device_package_enabled",
      {
        packageName,
        enabled,
        serial: serial ?? null,
      },
    );
  },
};
