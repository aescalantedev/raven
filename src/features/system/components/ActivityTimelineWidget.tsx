import {
  Camera,
  Link2,
  MonitorSmartphone,
  ShieldCheck,
} from "lucide-react";
import type { NavigationModuleId } from "../../../types/navigation.types";

interface ActivityTimelineWidgetProps {
  onNavigateModule: (moduleId: NavigationModuleId) => void;
}

interface TimelineItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
  icon: typeof MonitorSmartphone;
  accentClass: string;
}

const TIMELINE_DATA: TimelineItem[] = [
  {
    id: "act-1",
    title: "Duplicación de pantalla activa",
    detail: "Xiaomi 15T • 1080x2400 @ 60 FPS",
    timeAgo: "9s",
    icon: MonitorSmartphone,
    accentClass: "text-raven-error bg-raven-error/15 border-raven-error/30",
  },
  {
    id: "act-2",
    title: "Enlace enviado desde PC",
    detail: "http://localhost:1420/dashboard",
    timeAgo: "2 min",
    icon: Link2,
    accentClass: "text-raven-warning bg-raven-warning/15 border-raven-warning/30",
  },
  {
    id: "act-3",
    title: "Foto sincronizada a Galería",
    detail: "Raven_Screenshot_17934.png",
    timeAgo: "12 min",
    icon: Camera,
    accentClass: "text-raven-success bg-raven-success/15 border-raven-success/30",
  },
];

export function ActivityTimelineWidget({ onNavigateModule }: ActivityTimelineWidgetProps) {
  return (
    <div className="relative w-full rounded-2xl bg-gradient-to-br from-raven-surface via-raven-surface/85 to-raven-elevated/60 border border-raven-border p-3.5 shadow-sm hover:border-raven-accent/30 transition-all flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-[12.5px] font-bold text-raven-text">
          Línea de Actividad
        </h3>
        <button
          type="button"
          onClick={() => onNavigateModule("captures")}
          className="text-[11px] text-raven-accent hover:text-raven-accent/80 font-semibold transition-colors cursor-pointer"
        >
          Ver todo
        </button>
      </div>

      {/* Timeline items list */}
      <div className="flex flex-col gap-2 my-auto divide-y divide-raven-border/50">
        {TIMELINE_DATA.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2.5 pt-2 first:pt-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${item.accentClass}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold text-raven-text truncate leading-tight">
                    {item.title}
                  </div>
                  <div className="text-[10px] text-raven-muted font-mono truncate mt-0.5">
                    {item.detail}
                  </div>
                </div>
              </div>

              <span className="text-[10px] text-raven-muted font-mono shrink-0">
                {item.timeAgo}
              </span>
            </div>
          );
        })}
      </div>

      {/* Footer Security Badge */}
      <div className="mt-2.5 pt-2 border-t border-raven-border/70 flex items-center justify-between text-[10px] text-raven-muted">
        <div className="flex items-center gap-1.5 text-raven-success font-medium">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Conexión cifrada TLS 1.3</span>
        </div>
        <span className="font-mono opacity-60">ADB Over Wi-Fi</span>
      </div>
    </div>
  );
}
