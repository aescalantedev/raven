import type { NavigationModuleItem } from "../types/navigation.types";

export const NAVIGATION_MODULES: NavigationModuleItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Gestiona tu dispositivo Android desde el ordenador.",
  },
  {
    id: "device",
    label: "Dispositivo",
    description: "Información de hardware, red y parámetros de conexión ADB.",
  },
  {
    id: "apps",
    label: "Aplicaciones",
    description: "Administración de paquetes APK de usuario y del sistema.",
  },
  {
    id: "files",
    label: "Archivos",
    description: "Explorador y transferencia bidireccional entre PC y Android.",
  },
  {
    id: "captures",
    label: "Capturas",
    description: "Historial de capturas de pantalla y grabaciones de sesión.",
  },
  {
    id: "camera",
    label: "Cámara",
    description: "Control remoto de obturador y flujo de cámara del dispositivo.",
  },
  {
    id: "screen",
    label: "Pantalla",
    description: "Espejo interactivo de baja latencia impulsado por scrcpy.",
  },
  {
    id: "terminal",
    label: "Terminal ADB",
    description: "Consola interactiva para diagnóstico e inspección de shell.",
  },
  {
    id: "tools",
    label: "Herramientas",
    description: "Mantenimiento, optimización y rescate de datos de Android.",
  },
  {
    id: "settings",
    label: "Ajustes",
    description: "Configuración de rutas de binarios ADB, scrcpy y preferencias.",
  },
];
