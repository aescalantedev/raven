import {
  Camera,
  Folder,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Smartphone,
  Terminal,
  Wrench,
} from "lucide-react";
import type { ReactNode } from "react";
import ravenLogo from "../../assets/raven-logo.png";
import type { AdbEnvironmentStatus } from "../../services/ipc/contracts";
import type { NavigationModuleId, NavigationModuleItem } from "../../types/navigation.types";

interface SidebarProps {
  modules: NavigationModuleItem[];
  activeModule: NavigationModuleId;
  onSelectModule: (id: NavigationModuleId) => void;
  adbStatus: AdbEnvironmentStatus | null;
  connectedDevicesCount: number;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

function renderModuleIcon(id: NavigationModuleId, isActive: boolean): ReactNode {
  const cls = `w-4 h-4 shrink-0 transition-colors ${
    isActive ? "text-raven-accent" : "text-raven-muted group-hover:text-raven-text"
  }`;

  switch (id) {
    case "dashboard":
      return <Home className={cls} />;
    case "device":
      return <Smartphone className={cls} />;
    case "apps":
      return <LayoutGrid className={cls} />;
    case "files":
      return <Folder className={cls} />;
    case "captures":
      return <ImageIcon className={cls} />;
    case "camera":
      return <Camera className={cls} />;
    case "screen":
      return <Monitor className={cls} />;
    case "terminal":
      return <Terminal className={cls} />;
    case "tools":
      return <Wrench className={cls} />;
    case "settings":
      return <Settings className={cls} />;
  }
}

export function Sidebar({
  modules,
  activeModule,
  onSelectModule,
  adbStatus,
  connectedDevicesCount,
  isCollapsed,
  onToggleCollapse,
}: SidebarProps) {
  const isAdbAvailable = Boolean(adbStatus?.available);
  const statusTitle = !adbStatus
    ? "Verificando ADB..."
    : isAdbAvailable
      ? "ADB conectado"
      : "ADB no configurado";

  const statusSubtitle = !adbStatus
    ? "Iniciando diagnóstico"
    : isAdbAvailable
      ? connectedDevicesCount > 0
        ? `${connectedDevicesCount} dispositivo(s) detectado(s)`
        : `v${adbStatus.version ?? "activo"} · Listo para usar`
      : "Configurar ruta en Ajustes";

  return (
    <aside
      className={`shrink-0 h-full bg-raven-bg border-r border-raven-border flex flex-col justify-between py-4 select-none transition-all duration-300 ease-in-out ${
        isCollapsed ? "w-[68px] px-2" : "w-[216px] px-3"
      }`}
    >
      {/* Brand header */}
      <div className="flex flex-col min-h-0">
        <div
          className={`flex items-center pb-3.5 border-b border-raven-border/70 ${
            isCollapsed
              ? "flex-col gap-2 justify-center px-0 text-center"
              : "justify-between px-1.5"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`rounded-xl bg-[#0D0C12] border border-raven-border/80 overflow-hidden flex items-center justify-center shrink-0 transition-all ${
                isCollapsed ? "w-9 h-9" : "w-9 h-9"
              }`}
            >
              <img
                src={ravenLogo}
                alt="Raven Logo"
                className="w-8 h-8 object-contain"
              />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold tracking-[0.22em] text-raven-gold leading-none">
                  RAVEN
                </div>
                <div className="text-[9.5px] text-raven-muted tracking-wide mt-1 truncate">
                  Device Control
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            title={isCollapsed ? "Expandir panel lateral" : "Colapsar panel lateral"}
            className="p-1.5 rounded-lg text-raven-muted hover:text-raven-text hover:bg-raven-surface transition-colors cursor-pointer shrink-0"
            aria-label={isCollapsed ? "Expandir panel lateral" : "Colapsar panel lateral"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation list */}
        <nav
          aria-label="Navegación principal"
          className="mt-3.5 space-y-1 overflow-y-auto raven-scroll pr-0.5"
        >
          {modules.map((item) => {
            const isActive = item.id === activeModule;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectModule(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`group relative w-full flex items-center rounded-lg text-[12.5px] font-medium transition-all ${
                  isCollapsed
                    ? "justify-center h-10 px-0"
                    : "gap-3 px-3 py-2"
                } ${
                  isActive
                    ? "bg-gradient-to-r from-raven-accent/22 to-raven-accent/8 text-raven-text border border-raven-accent/35 shadow-[0_0_20px_rgba(155,131,245,0.12)]"
                    : "text-raven-muted hover:text-raven-text hover:bg-raven-surface/70 border border-transparent"
                }`}
              >
                {isActive && isCollapsed && (
                  <span className="absolute left-1 top-2 bottom-2 w-1 rounded-full bg-raven-accent" />
                )}
                {renderModuleIcon(item.id, isActive)}
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom ADB daemon status card */}
      <div className="mt-3 pt-3 border-t border-raven-border/70">
        <button
          type="button"
          onClick={() => onSelectModule(isAdbAvailable ? "device" : "settings")}
          title={`${statusTitle} · ${statusSubtitle}`}
          className={`w-full text-left rounded-xl bg-raven-surface hover:bg-raven-elevated border border-raven-border transition-colors cursor-pointer flex items-center ${
            isCollapsed
              ? "justify-center h-10 px-0"
              : "px-3 py-2.5 gap-2.5"
          }`}
        >
          <div
            className={`relative flex items-center justify-center w-5 h-5 rounded-full shrink-0 ${
              isAdbAvailable ? "bg-raven-success/15" : "bg-raven-error/15"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isAdbAvailable ? "bg-raven-success" : "bg-raven-error"
              }`}
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-raven-text leading-tight truncate">
                {statusTitle}
              </div>
              <div className="text-[10px] text-raven-muted leading-tight mt-0.5 truncate">
                {statusSubtitle}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
