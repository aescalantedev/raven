import {
  Activity,
  Camera,
  CheckCircle2,
  HardDrive,
  PackageCheck,
  RefreshCw,
  Smartphone,
  Terminal,
  Trash2,
  Video,
} from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import { activityIpcService } from "../../../services/ipc/activityIpc.service";
import type { ActivityLogEntry } from "../../../services/ipc/contracts";

interface RecentActivityPanelProps {
  entries?: ActivityLogEntry[];
}

function renderActivityIcon(kind: string): ReactNode {
  const cls = "w-3.5 h-3.5 text-raven-muted";
  switch (kind) {
    case "screenshot":
      return <Camera className={cls} />;
    case "screen_recording":
      return <Video className={cls} />;
    case "apk_install":
      return <PackageCheck className={cls} />;
    case "file_transfer":
      return <HardDrive className={cls} />;
    case "diagnostic_refresh":
      return <Activity className={cls} />;
    case "adb_command":
      return <Terminal className={cls} />;
    case "device_connected":
      return <Smartphone className={cls} />;
    default:
      return <Activity className={cls} />;
  }
}

export function RecentActivityPanel({}: RecentActivityPanelProps) {
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchLogs = useCallback(async () => {
    setIsLoading(true);
    const res = await activityIpcService.getRecentLogs(30);
    setIsLoading(false);
    if (res.ok) {
      setLogs(res.data);
    }
  }, []);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const handleClear = async () => {
    await activityIpcService.clearLogs();
    setLogs([]);
  };

  return (
    <PanelCard
      title="Actividad reciente"
      icon={<Activity className="w-4 h-4" />}
      headerRight={
        <div className="flex items-center gap-1.5">
          {logs.length > 0 ? (
            <button
              type="button"
              onClick={() => void handleClear()}
              title="Limpiar registro de actividad"
              className="p-1 rounded-md bg-raven-elevated hover:bg-raven-surface border border-raven-border text-raven-muted hover:text-raven-danger transition-colors cursor-pointer text-[10px]"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void fetchLogs()}
            disabled={isLoading}
            title="Actualizar registro"
            className="p-1 rounded-md bg-raven-elevated hover:bg-raven-surface border border-raven-border text-raven-muted hover:text-raven-text transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw
              className={`w-3 h-3 ${isLoading ? "animate-spin text-raven-accent" : ""}`}
            />
          </button>
        </div>
      }
      className="flex-1 min-h-0"
      bodyClassName="flex flex-col min-h-0"
    >
      <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-raven-border/60 pr-0.5">
        {logs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 text-[11.5px] text-raven-muted gap-1.5">
            <CheckCircle2 className="w-5 h-5 text-raven-muted/40" />
            <span>Sin actividad registrada todavía</span>
          </div>
        ) : (
          logs.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2.5 py-2 first:pt-0.5 last:pb-0.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-raven-elevated border border-raven-border flex items-center justify-center shrink-0">
                  {renderActivityIcon(entry.kind)}
                </div>
                <div className="min-w-0">
                  <div className="text-[11.5px] font-medium text-raven-text leading-tight truncate">
                    {entry.title}
                  </div>
                  <div className="text-[10px] text-raven-muted font-mono truncate mt-0.5">
                    {entry.detail}
                  </div>
                </div>
              </div>
              <span className="text-[10px] text-raven-muted/80 font-mono shrink-0">
                {entry.timestamp.slice(11, 19)}
              </span>
            </div>
          ))
        )}
      </div>
    </PanelCard>
  );
}
