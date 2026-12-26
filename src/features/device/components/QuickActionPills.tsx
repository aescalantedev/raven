import {
  Camera,
  ImagePlus,
  Lock,
  MonitorSmartphone,
  Send,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { capturesIpcService } from "../../../services/ipc/capturesIpc.service";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";
import type { NavigationModuleId } from "../../../types/navigation.types";

interface QuickActionPillsProps {
  selectedSerial?: string | null;
  onSelectModule: (moduleId: NavigationModuleId) => void;
  isDeviceAuthorized: boolean;
  onActionCompleted?: () => void;
}

interface ActionPill {
  id: string;
  label: string;
  sublabel: string;
  icon: typeof MonitorSmartphone;
  targetModule?: NavigationModuleId;
  actionId?: "screenshot" | "lock";
  iconBg: string;
  iconColor: string;
}

const ACTION_CARDS: ActionPill[] = [
  {
    id: "mirror",
    label: "Duplicar Pantalla",
    sublabel: "Scrcpy interactivo",
    icon: MonitorSmartphone,
    targetModule: "screen",
    iconBg: "bg-m3-primary-container/70 border-m3-primary/30",
    iconColor: "text-m3-on-primary-container",
  },
  {
    id: "screenshot",
    label: "Captura Rápida",
    sublabel: "Guardar en PC",
    icon: ImagePlus,
    actionId: "screenshot",
    iconBg: "bg-m3-tertiary-container/70 border-m3-tertiary/30",
    iconColor: "text-m3-on-tertiary-container",
  },
  {
    id: "files",
    label: "Enviar Archivos",
    sublabel: "Explorador ADB",
    icon: Send,
    targetModule: "files",
    iconBg: "bg-m3-secondary-container/70 border-m3-secondary/30",
    iconColor: "text-m3-on-secondary-container",
  },
  {
    id: "camera",
    label: "Cámara Remota",
    sublabel: "Stream en vivo",
    icon: Camera,
    targetModule: "camera",
    iconBg: "bg-raven-success/15 border-raven-success/30",
    iconColor: "text-raven-success",
  },
  {
    id: "lock",
    label: "Bloquear / Encender",
    sublabel: "Botón Power ADB",
    icon: Lock,
    actionId: "lock",
    iconBg: "bg-m3-error-container/60 border-m3-error/30",
    iconColor: "text-m3-on-error-container",
  },
  {
    id: "terminal",
    label: "Terminal ADB",
    sublabel: "Consola segura",
    icon: Terminal,
    targetModule: "terminal",
    iconBg: "bg-m3-primary-container/60 border-m3-primary/30",
    iconColor: "text-m3-on-primary-container",
  },
];

export function QuickActionPills({
  selectedSerial,
  onSelectModule,
  isDeviceAuthorized,
  onActionCompleted,
}: QuickActionPillsProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const showToast = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 2600);
  };

  const handleCardClick = async (card: ActionPill) => {
    if (card.targetModule) {
      onSelectModule(card.targetModule);
      return;
    }

    if (!selectedSerial || !isDeviceAuthorized) {
      showToast("Conecta y autoriza un dispositivo primero", true);
      return;
    }

    if (busyId) return;
    setBusyId(card.id);

    try {
      if (card.actionId === "screenshot") {
        const res = await capturesIpcService.takeScreenshot(selectedSerial);
        if (res.ok) {
          showToast(`Captura guardada: ${res.data.fileName}`);
          onActionCompleted?.();
        } else {
          showToast(res.error.message, true);
        }
      } else if (card.actionId === "lock") {
        const res = await toolsIpcService.toggleScreenLock(selectedSerial);
        if (res.ok) {
          showToast("Señal de encendido enviada");
          onActionCompleted?.();
        } else {
          showToast(res.error.message, true);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="relative w-full">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
        {ACTION_CARDS.map((card) => {
          const Icon = card.icon;
          const isBusy = busyId === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => void handleCardClick(card)}
              disabled={isBusy}
              className="group relative flex items-center gap-3 p-3 rounded-[20px] bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 hover:border-m3-outline transition-all cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-m3-primary disabled:opacity-60"
            >
              <div
                className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${card.iconBg}`}
              >
                <Icon className={`w-4 h-4 transition-colors ${card.iconColor}`} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-semibold text-m3-on-surface truncate leading-tight">
                  {isBusy ? "Ejecutando..." : card.label}
                </div>
                <div className="text-[10px] text-m3-on-surface-variant truncate mt-0.5 leading-tight">
                  {card.sublabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {toast && (
        <div
          className={`fixed bottom-4 right-5 z-50 px-3.5 py-2 rounded-full border shadow-xl text-[12px] font-medium ${
            toast.isError
              ? "bg-m3-error-container border-m3-error/40 text-m3-on-error-container"
              : "bg-m3-primary-container border-m3-primary/40 text-m3-on-primary-container"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
