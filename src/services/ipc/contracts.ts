/**
 * IPC contracts synchronized with the Rust backend (`src-tauri/src/`).
 * Only commands actually registered in `tauri::generate_handler!` are listed here.
 */

export type ExternalBinaryKind = "adb" | "scrcpy";

export type BinaryResolutionStrategy =
  | "bundled_sidecar"
  | "system_path"
  | { custom_path: string };

export interface ProcessSubsystemSummary {
  adbStrategy: BinaryResolutionStrategy;
  scrcpyStrategy: BinaryResolutionStrategy;
  activeProcesses: number;
  executionEnabled: boolean;
}

export interface BackendHealthStatus {
  appName: string;
  version: string;
  ipcReady: boolean;
  activeDeviceSerial: string | null;
  processSubsystem: ProcessSubsystemSummary;
}

export type AdbErrorCode =
  | "adb_not_found"
  | "invalid_adb_path"
  | "invalid_serial"
  | "invalid_endpoint"
  | "device_not_selected"
  | "device_not_found"
  | "device_unauthorized"
  | "device_offline"
  | "pairing_failed"
  | "connection_failed"
  | "command_timeout"
  | "execution_failed"
  | "invalid_package_name"
  | "package_not_found"
  | "no_launcher_activity"
  | "apk_incompatible"
  | "insufficient_storage"
  | "signature_mismatch"
  | "uninstall_restricted"
  | "invalid_path"
  | "path_not_found"
  | "permission_denied"
  | "overwrite_conflict"
  | "directory_not_empty"
  | "operation_cancelled";

export interface AdbServiceError {
  code: AdbErrorCode;
  message: string;
  details?: string | null;
}

export type AdbDeviceState =
  | "device"
  | "unauthorized"
  | "offline"
  | "authorizing"
  | "no_permissions"
  | { unknown: string };

export type AdbConnectionMethod = "usb" | "wireless" | "unknown";

export interface AdbDeviceListItem {
  serial: string;
  state: AdbDeviceState;
  isAuthorized: boolean;
  connectionMethod: AdbConnectionMethod;
  modelHint: string | null;
  productHint: string | null;
  deviceHint: string | null;
  transportId: string | null;
}

export interface AdbDeviceDetails {
  serial: string;
  state: AdbDeviceState;
  isAuthorized: boolean;
  connectionMethod: AdbConnectionMethod;
  manufacturer: string | null;
  brand: string | null;
  model: string | null;
  marketingName: string | null;
  androidVersion: string | null;
  sdkInt: number | null;
  batteryLevel: number | null;
  isCharging: boolean | null;
  ipEndpoint: string | null;
  updatedAtEpochMs: number;
}

export interface AdbEnvironmentStatus {
  available: boolean;
  version: string | null;
  resolvedExecutablePath: string | null;
  configuredCustomPath: string | null;
  strategy: BinaryResolutionStrategy;
  error: AdbServiceError | null;
}

export interface AdbDevicesSnapshot {
  devices: AdbDeviceListItem[];
  selectedSerial: string | null;
  checkedAtEpochMs: number;
}

export interface WirelessConnectionResult {
  pairedEndpoint: string | null;
  connectedEndpoint: string | null;
  autoConnected: boolean;
  message: string;
}

export interface QrPairingPollResult {
  state: "waiting_scan" | "paired_and_connected" | "paired_only";
  pairedEndpoint: string | null;
  connectedEndpoint: string | null;
  message: string;
}

// ============================================================================
// Phase 3: Native scrcpy-server v5.0.1 Client Contracts
// ============================================================================

export type ScrcpySessionState =
  | "idle"
  | "starting"
  | "connecting"
  | "streaming"
  | "stopping"
  | "error";

export interface ScrcpySessionConfig {
  maxSize: number;
  videoBitRate: number;
  maxFps: number;
}

export interface ScrcpySessionSnapshot {
  sessionId: string | null;
  deviceSerial: string | null;
  deviceName: string | null;
  serverVersion: string;
  state: ScrcpySessionState;
  width: number;
  height: number;
  codecString: string | null;
  config: ScrcpySessionConfig;
  errorMessage: string | null;
  updatedAtEpochMs: number;
}

export type TouchAction = "down" | "up" | "move" | "hover_move";
export type KeyAction = "down" | "up";

export type ViewerInputPayload =
  | {
      type: "pointer";
      action: TouchAction;
      pointer_x: number;
      pointer_y: number;
      container_width: number;
      container_height: number;
      pressure: number;
      buttons: number;
    }
  | {
      type: "wheel";
      pointer_x: number;
      pointer_y: number;
      container_width: number;
      container_height: number;
      delta_x: number;
      delta_y: number;
    }
  | {
      type: "keycode";
      action: KeyAction;
      keycode: number;
      meta_state: number;
    }
  | {
      type: "android_button";
      keycode: number;
    }
  | {
      type: "text";
      text: string;
    }
  | { type: "back_or_screen_on" }
  | { type: "expand_notifications" }
  | { type: "expand_quick_settings" }
  | { type: "collapse_panels" }
  | { type: "set_display_power"; on: boolean }
  | { type: "rotate_device" }
  | { type: "reset_video" };

export interface ScrcpyVideoFramePacket {
  ptsUs: number;
  width: number;
  height: number;
  isKeyFrame: boolean;
  annexBData: Uint8Array;
}

// ============================================================================
// Phase 4: Android Application Manager & File Explorer Contracts
// ============================================================================

export type AndroidAppCategory = "user" | "system";

export interface AndroidPackageSummary {
  packageName: string;
  displayName: string;
  isInferredName: boolean;
  apkPath: string | null;
  category: AndroidAppCategory;
  enabled: boolean;
  brandHint: string | null;
}

export interface AndroidPackageDetails {
  packageName: string;
  displayName: string;
  versionName: string | null;
  versionCode: string | null;
  apkPath: string | null;
  dataDir: string | null;
  category: AndroidAppCategory;
  enabled: boolean;
  firstInstallTime: string | null;
  lastUpdateTime: string | null;
  apkSizeBytes: number | null;
  launcherActivity: string | null;
}

export interface ApkInstallResult {
  fileName: string;
  filePath: string;
  apkSizeBytes: number;
  message: string;
  rawOutput: string;
}

export type UninstallMode = "full" | "current_user_only";

export interface UninstallPackageResult {
  packageName: string;
  mode: UninstallMode;
  removedForUserOnly: boolean;
  message: string;
}

export interface PackageStateChangeResult {
  packageName: string;
  enabled: boolean;
  message: string;
}

export type FsEntryKind = "directory" | "file" | "symlink";

export interface AndroidFsEntry {
  name: string;
  path: string;
  kind: FsEntryKind;
  sizeBytes: number | null;
  modifiedAt: string | null;
  permissions: string | null;
  symlinkTarget: string | null;
}

export interface AndroidDirectoryListing {
  currentPath: string;
  parentPath: string | null;
  entries: AndroidFsEntry[];
}

export interface AndroidPathMetadata {
  name: string;
  path: string;
  kind: FsEntryKind;
  sizeBytes: number;
  permissions: string;
  modifiedAt: string | null;
}

export interface LocalFsEntry {
  name: string;
  path: string;
  kind: FsEntryKind;
  sizeBytes: number | null;
  modifiedAtEpochMs: number | null;
}

export interface LocalQuickFolder {
  id: string;
  label: string;
  path: string;
}

export interface LocalDirectoryListing {
  currentPath: string;
  parentPath: string | null;
  quickFolders: LocalQuickFolder[];
  entries: LocalFsEntry[];
}

export type FileTransferDirection = "pc_to_android" | "android_to_pc";
export type FileTransferState =
  | "idle"
  | "running"
  | "completed"
  | "cancelled"
  | "error";

export interface FileTransferProgress {
  transferId: string;
  direction: FileTransferDirection;
  fileName: string;
  sourcePath: string;
  destinationPath: string;
  state: FileTransferState;
  progressPercent: number;
  bytesTotal: number | null;
  message: string;
}

export type RegisteredIpcCommand =
  | "get_backend_health"
  | "get_adb_environment_status"
  | "set_adb_custom_path"
  | "list_adb_devices"
  | "select_adb_device"
  | "get_adb_device_details"
  | "pair_wireless_device"
  | "connect_wireless_device"
  | "poll_qr_pairing_session"
  | "send_adb_keyevent"
  | "execute_adb_system_action"
  | "start_scrcpy_session"
  | "stop_scrcpy_session"
  | "get_scrcpy_session_status"
  | "send_scrcpy_control"
  | "list_device_packages"
  | "get_device_package_details"
  | "get_device_package_icon"
  | "launch_device_package"
  | "pick_apk_file"
  | "install_device_apk"
  | "uninstall_device_package"
  | "set_device_package_enabled"
  | "list_android_directory"
  | "get_android_path_metadata"
  | "create_android_directory"
  | "rename_android_entry"
  | "delete_android_entry"
  | "list_local_directory"
  | "pick_upload_file"
  | "transfer_device_file"
  | "cancel_file_transfer";

export interface IpcError {
  command: RegisteredIpcCommand;
  code: AdbErrorCode | "ipc_unavailable" | "unexpected_error";
  message: string;
  details?: string | null;
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: IpcError };
