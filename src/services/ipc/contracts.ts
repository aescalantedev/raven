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
      screen_width?: number;
      screen_height?: number;
    }
  | {
      type: "wheel";
      pointer_x: number;
      pointer_y: number;
      container_width: number;
      container_height: number;
      delta_x: number;
      delta_y: number;
      screen_width?: number;
      screen_height?: number;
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
  | "disconnect_wireless_device"
  | "poll_qr_pairing_session"
  | "send_adb_keyevent"
  | "execute_adb_system_action"
  | "start_scrcpy_session"
  | "stop_scrcpy_session"
  | "get_scrcpy_session_status"
  | "send_scrcpy_control"
  | "open_pip_window"
  | "close_pip_window"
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
  | "cancel_file_transfer"
  | "take_device_screenshot"
  | "start_screen_recording"
  | "stop_screen_recording"
  | "get_screen_recording_status"
  | "list_media_captures"
  | "delete_media_capture"
  | "open_media_capture"
  | "reveal_media_capture"
  | "get_device_diagnostics"
  | "get_device_notifications"
  | "get_device_media_session"
  | "dispatch_device_media_action"
  | "get_hardware_toggles_state"
  | "get_recent_activity_logs"
  | "clear_activity_logs"
  | "export_activity_logs"
  | "execute_terminal_command"
  | "open_device_settings"
  | "reboot_device_mode"
  | "toggle_device_screen_lock"
  | "get_device_logcat"
  | "optimize_device_memory"
  | "scan_device_media_rescue"
  | "clean_device_junk_files"
  | "scan_fastboot_devices"
  | "reboot_fastboot_device"
  | "list_device_cameras"
  | "start_camera_session"
  | "stop_camera_session"
  | "get_camera_session_status"
  | "take_camera_photo"
  | "start_camera_recording"
  | "stop_camera_recording";

export interface IpcError {
  command: RegisteredIpcCommand;
  code: AdbErrorCode | "ipc_unavailable" | "unexpected_error";
  message: string;
  details?: string | null;
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: IpcError };

// ============================================================================
// Phase 5: Media Captures, Recordings, Diagnostics & Activity Logging
// ============================================================================

export type MediaCaptureKind =
  | "screenshot"
  | "screen_recording"
  | "photo"
  | "camera_recording";

export interface MediaCaptureItem {
  id: string;
  kind: MediaCaptureKind;
  fileName: string;
  filePath: string;
  previewDataUrl?: string | null;
  createdAt: string;
  createdAtEpochMs: number;
  width?: number | null;
  height?: number | null;
  sizeBytes: number;
  durationSeconds?: number | null;
  deviceSerial?: string | null;
  deviceModel?: string | null;
}

export interface RecordingStatus {
  isRecording: boolean;
  startTimeEpochMs?: number | null;
  elapsedSeconds: number;
  outputFileName?: string | null;
  deviceSerial?: string | null;
  errorMessage?: string | null;
}

export interface StartRecordingOptions {
  bitRateBps?: number;
  timeLimitSeconds?: number;
  maxWidth?: number;
  maxHeight?: number;
}

export interface BatteryDiagnostics {
  level: number;
  scale: number;
  status: string;
  isCharging: boolean;
  health: string;
  present: boolean;
  temperatureCelsius?: number | null;
  voltageMv?: number | null;
  technology: string;
  powerSource: string;
}

export interface MemoryDiagnostics {
  ramTotalKb: number;
  ramFreeKb: number;
  ramAvailableKb: number;
  ramUsedKb: number;
  ramPercentUsed: number;
  swapTotalKb: number;
  swapFreeKb: number;
}

export interface StorageDiagnostics {
  dataTotalBytes: number;
  dataUsedBytes: number;
  dataAvailableBytes: number;
  dataPercentUsed: number;
}

export interface DisplayDiagnostics {
  physicalWidth: number;
  physicalHeight: number;
  physicalDensityDpi: number;
  overrideDensityDpi?: number | null;
}

export interface SystemDiagnosticsSnapshot {
  serial: string;
  deviceLabel?: string | null;
  battery?: BatteryDiagnostics | null;
  memory?: MemoryDiagnostics | null;
  storage?: StorageDiagnostics | null;
  display?: DisplayDiagnostics | null;
  uptimeSeconds?: number | null;
  uptimeFormatted?: string | null;
  cpuLoadAverages: number[];
  socPlatform?: string | null;
  cpuAbi?: string | null;
  androidVersion?: string | null;
  sdkInt?: number | null;
  checkedAtEpochMs: number;
}

export interface ActivityLogEntry {
  id: string;
  kind: string;
  title: string;
  detail: string;
  timestamp: string;
  timestampEpochMs: number;
  deviceSerial?: string | null;
  status: string;
  exitCode?: number | null;
  durationMs?: number | null;
}

// ============================================================================
// Phase 6: Controlled ADB Terminal & Advanced Device Tools
// ============================================================================

export interface TerminalExecutionResult {
  command: string;
  sanitizedArgs: string[];
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  timestamp: string;
  deviceSerial: string;
  isError: boolean;
  warning?: string | null;
}

export type DeviceRebootMode = "normal" | "recovery" | "bootloader";

export type SettingsTarget =
  | "general"
  | "developer"
  | "display"
  | "apps"
  | "battery"
  | "wifi";

export interface ToolActionResult {
  success: boolean;
  action: string;
  message: string;
}

export interface LogcatDumpResult {
  serial: string;
  lineCount: number;
  lines: string[];
  timestamp: string;
}

export interface MediaRescueScanResult {
  photoCount: number;
  videoCount: number;
  totalCount: number;
  directoriesScanned: string[];
  durationMs: number;
}

export interface JunkCleanResult {
  cleanedItems: number;
  message: string;
  durationMs: number;
}

// ============================================================================
// Phase 7: Android Camera Streaming, Photography & Recording Contracts
// ============================================================================

export interface CameraDeviceInfo {
  id: string;
  facing: string;
  maxResolution: string;
  width: number;
  height: number;
  fpsList: number[];
  zoomRange: string | null;
  label: string;
}

export interface CameraSessionConfig {
  cameraId: string;
  cameraFacing?: string | null;
  maxSize: number;
  fps: number;
  bitRate: number;
  highSpeed: boolean;
}

export type CameraSessionState =
  | "idle"
  | "starting"
  | "connecting"
  | "streaming"
  | "stopping"
  | "error";

export interface CameraSessionSnapshot {
  sessionId: string | null;
  deviceSerial: string | null;
  deviceName: string | null;
  cameraId: string;
  cameraFacing: string;
  state: CameraSessionState;
  width: number;
  height: number;
  fps: number;
  isRecording: boolean;
  recordingElapsedSeconds: number;
  errorMessage: string | null;
  updatedAtEpochMs: number;
}

export interface DeviceNotificationItem {
  id: string;
  packageName: string;
  appLabel: string;
  title: string;
  text: string;
  postTimeEpochMs: number | null;
  isOngoing: boolean;
  source: "adb_readonly" | "companion_hybrid" | string;
}

export interface DeviceNotificationsSnapshot {
  source: "adb_readonly" | "companion_hybrid" | string;
  canReply: boolean;
  items: DeviceNotificationItem[];
  fetchedAtEpochMs: number;
}

export type MediaControlAction =
  | "play"
  | "pause"
  | "play_pause"
  | "next"
  | "previous";

export interface DeviceMediaSessionSnapshot {
  hasActiveSession: boolean;
  packageName: string | null;
  appLabel: string;
  title: string;
  artist: string;
  album: string;
  playbackState: "playing" | "paused" | "stopped" | "unknown" | string;
  fetchedAtEpochMs: number;
}

export interface HardwareTogglesState {
  wifiEnabled: boolean;
  bluetoothEnabled: boolean;
  dndEnabled: boolean;
}

export type FastbootRebootTarget = "system" | "recovery" | "bootloader";

export interface FastbootDeviceInfo {
  serial: string;
  mode: string;
  product: string | null;
  unlocked: boolean | null;
  currentSlot: string | null;
  bootloaderVersion: string | null;
  batteryVoltage: string | null;
}

export interface FastbootSnapshot {
  available: boolean;
  devices: FastbootDeviceInfo[];
}
