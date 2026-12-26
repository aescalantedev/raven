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
import { NAVIGATION_GROUP_LABELS } from "../../app/navigation";
import ravenLogo from "../../assets/raven-logo.png";
import type { AdbEnvironmentStatus } from "../../services/ipc/contracts";
import type {
  NavigationGroupId,
  NavigationModuleId,
  NavigationModuleItem,
} from "../../types/navigation.types";

interface SidebarProps {
  modules: NavigationModuleItem[];
  activeModule: NavigationModuleId;
  onSelectModule: (id: NavigationModuleId) => void;
  adbStatus: AdbEnvironmentStatus | null;
  connectedDevicesCount: number;
  hasAuthorizedDevice: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

function renderModuleIcon(id: NavigationModuleId, isActive: boolean): ReactNode {
  const cls = `w-4 h-4 shrink-0 transition-colors ${
    isActive
      ? "text-m3-on-primary-container"
      : "text-m3-on-surface-variant group-hover:text-m3-on-surface"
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

const ORDERED_GROUPS: Exclude<NavigationGroupId, "utility">[] = [
  "control",
  "manage",
  "system",
];

export function Sidebar({
  modules,
  activeModule,
  onSelectModule,
  adbStatus,
  connectedDevicesCount,
  hasAuthorizedDevice,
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

  const utilityModules = modules.filter((m) => m.group === "utility");

  const renderNavButton = (item: NavigationModuleItem) => {
    const isActive = item.id === activeModule;
    const needsDevice = Boolean(item.requiresDevice && !hasAuthorizedDevice);

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectModule(item.id)}
        title={
          isCollapsed
            ? `${item.label}${needsDevice ? " (requiere dispositivo)" : ""}`
            : undefined
        }
        className={`group relative w-full flex items-center rounded-full text-[12.5px] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary ${
          isCollapsed ? "justify-center h-10 px-0" : "justify-between px-3.5 py-2"
        } ${
          isActive
            ? "bg-m3-primary-container text-m3-on-primary-container shadow-sm"
            : needsDevice
              ? "text-m3-on-surface-variant/65 hover:text-m3-on-surface hover:bg-m3-surface-container-high/50"
              : "text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high/70"
        }`}
      >
        <span className={`flex items-center min-w-0 ${isCollapsed ? "" : "gap-3"}`}>
          {renderModuleIcon(item.id, isActive)}
          {!isCollapsed && <span className="truncate">{item.label}</span>}
        </span>

        {!isCollapsed && needsDevice && !isActive && (
          <span
            className="w-1.5 h-1.5 rounded-full bg-m3-outline-variant shrink-0"
            title="Requiere dispositivo autorizado"
          />
        )}
      </button>
    );
  };

  return (
    <aside
      className={`shrink-0 h-full bg-m3-surface-container-low border-r border-m3-outline-variant/50 flex flex-col justify-between py-4 select-none transition-all duration-300 ease-in-out ${
        isCollapsed ? "w-[72px] px-2" : "w-[228px] px-3"
      }`}
    >
      {/* Brand header */}
      <div className="flex flex-col min-h-0 flex-1">
        <div
          className={`flex items-center pb-3.5 border-b border-m3-outline-variant/50 ${
            isCollapsed
              ? "flex-col gap-2 justify-center px-0 text-center"
              : "justify-between px-1.5"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#0D0C12] border border-m3-outline-variant/60 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src={ravenLogo}
                alt="Raven Logo"
                className="w-8 h-8 object-contain"
              />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold tracking-[0.22em] text-m3-tertiary leading-none">
                  RAVEN
                </div>
                <div className="text-[9.5px] text-m3-on-surface-variant tracking-wide mt-1 truncate">
                  Device Control
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            title={isCollapsed ? "Expandir panel lateral" : "Colapsar panel lateral"}
            className="p-1.5 rounded-full text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container-high transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-m3-primary"
            aria-label={isCollapsed ? "Expandir panel lateral" : "Colapsar panel lateral"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Grouped Navigation list */}
        <nav
          aria-label="Navegación principal"
          className="mt-3 flex-1 overflow-y-auto raven-scroll pr-0.5 space-y-3.5"
        >
          {ORDERED_GROUPS.map((groupId) => {
            const groupItems = modules.filter((m) => m.group === groupId);
            if (groupItems.length === 0) return null;
            return (
              <div key={groupId} className="space-y-1">
                {!isCollapsed ? (
                  <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-m3-on-surface-variant/70">
                    {NAVIGATION_GROUP_LABELS[groupId]}
                  </div>
                ) : (
                  <div className="mx-3 border-t border-m3-outline-variant/40 my-1" />
                )}
                <div className="space-y-0.5">{groupItems.map(renderNavButton)}</div>
              </div>
            );
          })}
        </nav>
      </div>

      {/* Bottom utility item + ADB daemon status card */}
      <div className="mt-3 pt-2.5 border-t border-m3-outline-variant/50 space-y-2">
        {utilityModules.map(renderNavButton)}

        <button
          type="button"
          onClick={() => onSelectModule(isAdbAvailable ? "device" : "settings")}
          title={isCollapsed ? `${statusTitle} — ${statusSubtitle}` : undefined}
          className={`w-full text-left rounded-2xl bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 transition-colors cursor-pointer flex items-center focus-visible:outline-2 focus-visible:outline-m3-primary ${
            isCollapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2.5"
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isAdbAvailable ? "bg-raven-success" : "bg-m3-error"
            }`}
          />
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-m3-on-surface leading-tight truncate">
                {statusTitle}
              </div>
              <div className="text-[10px] text-m3-on-surface-variant mt-0.5 truncate">
                {statusSubtitle}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
