import type { QuickToolItem } from "../models/device.model";

export const QUICK_TOOLS_CATALOG: QuickToolItem[] = [
  {
    id: "screen-control",
    title: "Control de pantalla",
    description: "Ver y controlar el dispositivo",
    targetModule: "screen",
  },
  {
    id: "install-apk",
    title: "Instalar APK",
    description: "Instala aplicaciones desde tu PC",
    targetModule: "apps",
  },
  {
    id: "uninstall-apps",
    title: "Desinstalar apps",
    description: "Elimina aplicaciones del sistema o de usuario",
    targetModule: "apps",
    tone: "danger",
  },
  {
    id: "screenshot",
    title: "Capturar pantalla",
    description: "Guarda imágenes de tu dispositivo",
    targetModule: "captures",
  },
  {
    id: "take-photo",
    title: "Tomar foto",
    description: "Usa la cámara de tu dispositivo",
    targetModule: "camera",
  },
  {
    id: "file-explorer",
    title: "Explorador de archivos",
    description: "Gestiona los archivos del dispositivo",
    targetModule: "files",
  },
  {
    id: "adb-terminal",
    title: "Terminal ADB",
    description: "Ejecuta comandos y accede a la shell",
    targetModule: "terminal",
    fullWidth: true,
  },
];
