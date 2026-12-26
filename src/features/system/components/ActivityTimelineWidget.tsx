import {
  Activity,
  Camera,
  CheckCircle2,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { activityIpcService } from "../../../services/ipc/activityIpc.service";
import type { ActivityLogEntry } from "../../../services/ipc/contracts";
import type { NavigationModuleId } from "../../../types/navigation.types";

interface ActivityTimelineWidgetProps {
  onNavigateModule: (moduleId: NavigationModuleId) => void;
  refreshTrigger?: string | null;
}

function resolveKindStyle(kind: string, status: string) {
  if (status === "error" || status === "failed") {
    return {
      icon: XCircle,
      accentClass: "text-m3-error bg-m3-error-container/50 border-m3-error/30",
    };
  }
  switch (kind) {
    case "camera":
    case "screenshot":
    case "screen_recording":
      return {
        icon: Camera,
        accentClass: "text-m3-tertiary bg-m3-tertiary-container/50 border-m3-tertiary/30",
      };
    case "scrcpy":
      return {
        icon: MonitorSmartphone,
        accentClass: "text-m3-primary bg-m3-primary-container/60 border-m3-primary/30",
      };
    case "terminal":
      return {
        icon: Terminal,
        accentClass: "text-m3-secondary bg-m3-secondary-container/60 border-m3-secondary/30",
      };
    case "adb_command":
      return {
        icon: Wrench,
        accentClass: "text-m3-primary bg-m3-primary-container/50 border-m3-primary/25",
      };
    default:
      return {
        icon: CheckCircle2,
        accentClass: "text-raven-success bg-raven-success/15 border-raven-success/30",
      };
  }
}

export function ActivityTimelineWidget({
  onNavigateModule,
  refreshTrigger,
}: ActivityTimelineWidgetProps) {
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await activityIpcService.getRecentLogs(4);
      if (res.ok) {
        setLogs(res.data);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, refreshTrigger]);

  return (
    <div className="relative w-full h-full rounded-[24px] bg-m3-surface-container border border-m3-outline-variant/60 p-4 transition-all hover:border-m3-outline flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-m3-primary" />
          <h3 className="text-[12.5px] font-semibold text-m3-on-surface tracking-tight">
            Línea de Actividad
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="p-1 rounded-full text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high transition-colors cursor-pointer"
            title="Actualizar actividad"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule("captures")}
            className="text-[11px] text-m3-primary hover:underline font-medium transition-colors cursor-pointer"
          >
            Ver galería
          </button>
        </div>
      </div>

      {/* Timeline items list */}
      <div className="flex flex-col gap-2 my-auto divide-y divide-m3-outline-variant/40">
        {logs.length === 0 ? (
          <div className="py-4 text-center text-[11px] text-m3-on-surface-variant">
            Sin actividad registrada en esta sesión.
          </div>
        ) : (
          logs.map((item) => {
            const { icon: Icon, accentClass } = resolveKindStyle(item.kind, item.status);
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2.5 pt-2 first:pt-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${accentClass}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-m3-on-surface truncate leading-tight">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-m3-on-surface-variant font-mono truncate mt-0.5">
                      {item.detail}
                    </div>
                  </div>
                </div>

                <span className="text-[10px] text-m3-on-surface-variant font-mono shrink-0">
                  {item.timestamp}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Security Badge */}
      <div className="mt-2.5 pt-2 border-t border-m3-outline-variant/50 flex items-center justify-between text-[10px] text-m3-on-surface-variant">
        <div className="flex items-center gap-1.5 text-raven-success font-medium">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Registro local en vivo</span>
        </div>
        <span className="font-mono opacity-75">ADB IPC</span>
      </div>
    </div>
  );
}
