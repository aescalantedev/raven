import {
  Bell,
  Camera,
  ClipboardPaste,
  Keyboard,
  MonitorSmartphone,
  Send,
} from "lucide-react";
import { useState } from "react";
import type { NavigationModuleId } from "../../../types/navigation.types";

interface QuickActionPillsProps {
  onSelectModule: (moduleId: NavigationModuleId) => void;
  isDeviceAuthorized: boolean;
}

interface ActionPill {
  id: string;
  label: string;
  sublabel: string;
  icon: typeof MonitorSmartphone;
  targetModule?: NavigationModuleId;
  actionId?: string;
  iconBg: string;
  iconColor: string;
}

const ACTION_CARDS: ActionPill[] = [
  {
    id: "mirror",
    label: "Duplicar Pantalla",
    sublabel: "Scrcpy 60 FPS",
    icon: MonitorSmartphone,
    targetModule: "screen",
    iconBg: "bg-raven-error/15 border-raven-error/30",
    iconColor: "text-raven-error group-hover:text-raven-text",
  },
  {
    id: "files",
    label: "Enviar Archivos",
    sublabel: "Arrastra y suelta",
    icon: Send,
    targetModule: "files",
    iconBg: "bg-raven-accent/15 border-raven-accent/30",
    iconColor: "text-raven-accent group-hover:text-raven-text",
  },
  {
    id: "clipboard",
    label: "Portapapeles",
    sublabel: "Sincronizado auto",
    icon: ClipboardPaste,
    targetModule: "tools",
    iconBg: "bg-raven-gold/15 border-raven-gold/30",
    iconColor: "text-raven-gold group-hover:text-raven-text",
  },
  {
    id: "find_phone",
    label: "Hacer Sonar",
    sublabel: "Sonar al máx.",
    icon: Bell,
    actionId: "ring_alarm",
    iconBg: "bg-raven-warning/15 border-raven-warning/30",
    iconColor: "text-raven-warning group-hover:text-raven-text",
  },
  {
    id: "camera",
    label: "Cámara Web 4K",
    sublabel: "Continuity Cam",
    icon: Camera,
    targetModule: "camera",
    iconBg: "bg-raven-success/15 border-raven-success/30",
    iconColor: "text-raven-success group-hover:text-raven-text",
  },
  {
    id: "keyboard",
    label: "Teclado Remoto",
    sublabel: "Escribir en móvil",
    icon: Keyboard,
    targetModule: "terminal",
    iconBg: "bg-raven-accent/15 border-raven-accent/30",
    iconColor: "text-raven-accent group-hover:text-raven-text",
  },
];

export function QuickActionPills({
  onSelectModule,
  isDeviceAuthorized,
}: QuickActionPillsProps) {
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleClick = (pill: ActionPill) => {
    if (pill.targetModule) {
      onSelectModule(pill.targetModule);
    } else if (pill.actionId === "ring_alarm") {
      setToastMessage("🔔 Haciendo sonar el dispositivo al máximo...");
      setTimeout(() => setToastMessage(null), 2500);
    }
  };

  return (
    <div className="relative w-full">
      {/* 6 Cards spanning 100% full width, completely dynamic with theme tokens */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 w-full">
        {ACTION_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleClick(card)}
              disabled={!isDeviceAuthorized}
              className="group relative flex flex-col items-center justify-center p-3.5 rounded-2xl bg-gradient-to-b from-raven-surface to-raven-elevated/70 hover:from-raven-elevated hover:to-raven-surface border border-raven-border hover:border-raven-accent/40 transition-all text-center disabled:opacity-45 disabled:cursor-not-allowed shadow-xs hover:shadow-md cursor-pointer"
            >
              {/* Centered Icon with theme token color */}
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border transition-all duration-300 group-hover:scale-110 mb-2.5 ${card.iconBg}`}
              >
                <Icon className={`w-5 h-5 ${card.iconColor}`} />
              </div>

              {/* Title & Subtitle centered */}
              <div className="w-full">
                <div className="text-[12.5px] font-bold text-raven-text group-hover:text-raven-text truncate leading-tight">
                  {card.label}
                </div>
                <div className="text-[10.5px] text-raven-muted group-hover:text-raven-text/80 truncate mt-1">
                  {card.sublabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {toastMessage && (
        <div className="absolute -top-8 right-3 text-xs font-semibold text-raven-warning bg-raven-surface px-3 py-1 rounded-full border border-raven-warning/40 animate-fade-in shadow-lg">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
