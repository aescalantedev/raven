import {
  Camera,
  Download,
  FolderOpen,
  Image as ImageIcon,
  MonitorSmartphone,
  Terminal,
  Trash2,
} from "lucide-react";
import type { ReactNode } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import type { NavigationModuleId } from "../../../types/navigation.types";
import type { QuickToolIconId, QuickToolItem } from "../models/device.model";

interface QuickToolsCardProps {
  tools: QuickToolItem[];
  onSelectModule: (moduleId: NavigationModuleId) => void;
}

function renderQuickToolIcon(iconId: QuickToolIconId, isDanger: boolean): ReactNode {
  const colorClass = isDanger ? "text-raven-error" : "text-raven-accent";
  const className = `w-4 h-4 ${colorClass}`;

  switch (iconId) {
    case "screen-control":
      return <MonitorSmartphone className={className} />;
    case "install-apk":
      return <Download className={className} />;
    case "uninstall-apps":
      return <Trash2 className={className} />;
    case "screenshot":
      return <ImageIcon className={className} />;
    case "take-photo":
      return <Camera className={className} />;
    case "file-explorer":
      return <FolderOpen className={className} />;
    case "adb-terminal":
      return <Terminal className={className} />;
  }
}

export function QuickToolsCard({ tools, onSelectModule }: QuickToolsCardProps) {
  return (
    <PanelCard
      title="Herramientas rápidas"
      className="flex-1 min-h-0"
      bodyClassName="flex flex-col min-h-0"
    >
      <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0 auto-rows-fr">
        {tools.map((tool) => {
          const isDanger = tool.tone === "danger";
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => onSelectModule(tool.targetModule)}
              className={`group text-left rounded-lg bg-raven-elevated/75 hover:bg-raven-elevated border border-raven-border hover:border-raven-accent/45 transition-all p-2.5 flex flex-col justify-between min-h-0 ${
                tool.fullWidth ? "col-span-2 flex-row items-center gap-3" : ""
              }`}
            >
              <div
                className={`flex items-center gap-2.5 ${
                  tool.fullWidth ? "" : "mb-1.5"
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                    isDanger
                      ? "bg-raven-error/10 border-raven-error/25 group-hover:border-raven-error/45"
                      : "bg-raven-accent/10 border-raven-accent/20 group-hover:border-raven-accent/45"
                  }`}
                >
                  {renderQuickToolIcon(tool.id, isDanger)}
                </div>
                {tool.fullWidth && (
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-raven-text leading-tight">
                      {tool.title}
                    </div>
                    <div className="text-[10.5px] text-raven-muted truncate mt-0.5">
                      {tool.description}
                    </div>
                  </div>
                )}
              </div>

              {!tool.fullWidth && (
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-raven-text leading-snug truncate">
                    {tool.title}
                  </div>
                  <div className="text-[10.5px] text-raven-muted leading-snug line-clamp-2 mt-0.5">
                    {tool.description}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </PanelCard>
  );
}
