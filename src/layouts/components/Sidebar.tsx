import {
  Camera,
  Folder,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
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
    <aside className="w-[216px] shrink-0 h-full bg-raven-bg border-r border-raven-border flex flex-col justify-between px-3 py-4 select-none">
      {/* Brand header */}
      <div className="flex flex-col min-h-0">
        <div className="flex items-center gap-2.5 px-2 pb-4 border-b border-raven-border/70">
          <div className="w-10 h-10 rounded-xl bg-[#0D0C12] border border-raven-border/80 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src={ravenLogo}
              alt="Raven Logo"
              className="w-9 h-9 object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold tracking-[0.26em] text-raven-gold leading-none">
              RAVEN
            </div>
            <div className="text-[10px] text-raven-muted tracking-wide mt-1 truncate">
              Android Device Control
            </div>
          </div>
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
                className={`group relative w-full flex items-center gap-3 px-3 py-2 rounded-lg text-[12.5px] font-medium transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-raven-accent/22 to-raven-accent/8 text-raven-text border border-raven-accent/35 shadow-[0_0_20px_rgba(155,131,245,0.12)]"
                    : "text-raven-muted hover:text-raven-text hover:bg-raven-surface/70 border border-transparent"
                }`}
              >
                {renderModuleIcon(item.id, isActive)}
                <span className="truncate">{item.label}</span>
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
          title={adbStatus?.resolvedExecutablePath ?? statusSubtitle}
          className="w-full text-left rounded-xl bg-raven-surface hover:bg-raven-elevated border border-raven-border px-3 py-2.5 flex items-center gap-2.5 transition-colors"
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
          <div className="min-w-0">
            <div className="text-[11.5px] font-semibold text-raven-text leading-tight truncate">
              {statusTitle}
            </div>
            <div className="text-[10px] text-raven-muted leading-tight mt-0.5 truncate">
              {statusSubtitle}
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
}
