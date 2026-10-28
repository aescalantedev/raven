import type {
  AdbConnectionMethod,
  AdbDeviceDetails,
  AdbDeviceListItem,
  AdbDeviceState,
} from "../../../services/ipc/contracts";
import type { NavigationModuleId } from "../../../types/navigation.types";

export type QuickToolIconId =
  | "screen-control"
  | "install-apk"
  | "uninstall-apps"
  | "screenshot"
  | "take-photo"
  | "file-explorer"
  | "adb-terminal";

export interface QuickToolItem {
  id: QuickToolIconId;
  title: string;
  description: string;
  targetModule: NavigationModuleId;
  tone?: "default" | "danger";
  fullWidth?: boolean;
}

export function formatAdbStateLabel(state: AdbDeviceState): {
  label: string;
  variant: "success" | "warning" | "error" | "neutral";
} {
  if (state === "device") {
    return { label: "Conectado", variant: "success" };
  }
  if (state === "unauthorized" || state === "authorizing" || state === "no_permissions") {
    return { label: "No autorizado", variant: "warning" };
  }
  if (state === "offline") {
    return { label: "Desconectado (Offline)", variant: "error" };
  }
  return { label: "Estado desconocido", variant: "neutral" };
}

export function formatConnectionMethodLabel(method: AdbConnectionMethod): string {
  switch (method) {
    case "wireless":
      return "Inalámbrico (TCP/IP)";
    case "usb":
      return "Cable USB";
    default:
      return "No determinado";
  }
}

export function resolveDeviceDisplayName(
  listItem: AdbDeviceListItem | null,
  details: AdbDeviceDetails | null,
): string {
  if (details?.marketingName) {
    return details.marketingName;
  }
  if (details?.manufacturer && details?.model) {
    const mfg = details.manufacturer.trim();
    const mdl = details.model.trim();
    if (mdl.toLowerCase().startsWith(mfg.toLowerCase())) {
      return mdl;
    }
    return `${mfg} ${mdl}`;
  }
  if (details?.model) {
    return details.model;
  }
  if (listItem?.modelHint) {
    return listItem.modelHint;
  }
  if (listItem?.serial) {
    return listItem.serial;
  }
  return "Dispositivo Android";
}
