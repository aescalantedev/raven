export type NavigationModuleId =
  | "dashboard"
  | "device"
  | "apps"
  | "files"
  | "captures"
  | "camera"
  | "screen"
  | "terminal"
  | "tools"
  | "settings";

export type NavigationGroupId = "control" | "manage" | "system" | "utility";

export interface NavigationModuleItem {
  id: NavigationModuleId;
  label: string;
  description: string;
  group: NavigationGroupId;
  requiresDevice?: boolean;
}
