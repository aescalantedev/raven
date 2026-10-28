import {
  Activity,
  Camera,
  PackageCheck,
  Smartphone,
  Terminal,
} from "lucide-react";
import type { ReactNode } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import type { ActivityEventKind, ActivityLogEntry } from "../models/system.model";

interface RecentActivityPanelProps {
  entries: ActivityLogEntry[];
}

function renderActivityIcon(kind: ActivityEventKind): ReactNode {
  const cls = "w-3.5 h-3.5 text-raven-muted";
  switch (kind) {
    case "screenshot":
      return <Camera className={cls} />;
    case "apk-install":
      return <PackageCheck className={cls} />;
    case "adb-command":
      return <Terminal className={cls} />;
    case "device-connected":
      return <Smartphone className={cls} />;
  }
}

export function RecentActivityPanel({ entries }: RecentActivityPanelProps) {
  return (
    <PanelCard
      title="Actividad reciente"
      icon={<Activity className="w-4 h-4" />}
      headerRight={
        <span className="text-[11px] font-medium text-raven-muted hover:text-raven-accent transition-colors cursor-default">
          Ver todo
        </span>
      }
      className="flex-1 min-h-0"
      bodyClassName="flex flex-col min-h-0"
    >
      <div className="flex-1 min-h-0 overflow-y-auto raven-scroll divide-y divide-raven-border/60 pr-0.5">
        {entries.map((entry) => (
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

            <span className="text-[10.5px] text-raven-muted tabular-nums shrink-0">
              {entry.timestamp}
            </span>
          </div>
        ))}
      </div>
    </PanelCard>
  );
}
