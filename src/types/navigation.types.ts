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

export interface NavigationModuleItem {
  id: NavigationModuleId;
  label: string;
  description: string;
}
