import type { ActivityLogEntry } from "../models/system.model";

export const MOCK_RECENT_ACTIVITY: ActivityLogEntry[] = [
  {
    id: "act-1",
    kind: "screenshot",
    title: "Captura de pantalla guardada",
    detail: "Screenshot_2025-04-22_10-41-32.png",
    timestamp: "10:41",
  },
  {
    id: "act-2",
    kind: "apk-install",
    title: "APK instalado",
    detail: "com.instagram.android",
    timestamp: "10:23",
  },
  {
    id: "act-3",
    kind: "adb-command",
    title: "Comando ADB ejecutado",
    detail: "pm uninstall --user 0 com.miui.bugreport",
    timestamp: "09:57",
  },
  {
    id: "act-4",
    kind: "device-connected",
    title: "Conexión de dispositivo",
    detail: "Xiaomi 15T",
    timestamp: "09:32",
  },
];
