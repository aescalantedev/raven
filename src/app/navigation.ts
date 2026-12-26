import type { NavigationGroupId, NavigationModuleItem } from "../types/navigation.types";

export const NAVIGATION_GROUP_LABELS: Record<Exclude<NavigationGroupId, "utility">, string> = {
  control: "Control",
  manage: "Gestión",
  system: "Sistema",
};

export const NAVIGATION_MODULES: NavigationModuleItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Resumen del dispositivo, telemetría y accesos rápidos.",
    group: "control",
  },
  {
    id: "screen",
    label: "Pantalla",
    description: "Espejo interactivo de baja latencia impulsado por scrcpy.",
    group: "control",
    requiresDevice: true,
  },
  {
    id: "camera",
    label: "Cámara",
    description: "Flujo de cámara del dispositivo y captura remota.",
    group: "control",
    requiresDevice: true,
  },
  {
    id: "apps",
    label: "Aplicaciones",
    description: "Administración de paquetes APK de usuario y del sistema.",
    group: "manage",
    requiresDevice: true,
  },
  {
    id: "files",
    label: "Archivos",
    description: "Explorador y transferencia bidireccional entre PC y Android.",
    group: "manage",
    requiresDevice: true,
  },
  {
    id: "captures",
    label: "Capturas",
    description: "Historial de capturas de pantalla y grabaciones locales.",
    group: "manage",
  },
  {
    id: "device",
    label: "Dispositivo y Wi-Fi",
    description: "Vinculación USB, código QR, PIN inalámbrico y hardware.",
    group: "system",
  },
  {
    id: "terminal",
    label: "Terminal ADB",
    description: "Consola interactiva para diagnóstico e inspección de shell.",
    group: "system",
    requiresDevice: true,
  },
  {
    id: "tools",
    label: "Herramientas",
    description: "Mantenimiento, optimización y rescate de datos de Android.",
    group: "system",
    requiresDevice: true,
  },
  {
    id: "settings",
    label: "Ajustes",
    description: "Apariencia Material 3, rutas de binarios ADB y preferencias.",
    group: "utility",
  },
];
