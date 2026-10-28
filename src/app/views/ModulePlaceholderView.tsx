import { ArrowLeft, Layers } from "lucide-react";
import { PanelCard } from "../../core/components/PanelCard";
import { StatusBadge } from "../../core/components/StatusBadge";
import type { BackendHealthStatus } from "../../services/ipc/contracts";
import type { NavigationModuleId, NavigationModuleItem } from "../../types/navigation.types";

interface ModulePlaceholderViewProps {
  moduleItem: NavigationModuleItem;
  backendHealth: BackendHealthStatus | null;
  onReturnDashboard: (id: NavigationModuleId) => void;
}

export function ModulePlaceholderView({
  moduleItem,
  backendHealth,
  onReturnDashboard,
}: ModulePlaceholderViewProps) {
  return (
    <div className="h-full w-full flex items-center justify-center p-6">
      <PanelCard className="max-w-lg w-full" bodyClassName="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="w-10 h-10 rounded-xl bg-raven-accent/15 border border-raven-accent/30 flex items-center justify-center text-raven-accent">
            <Layers className="w-5 h-5" />
          </div>
          <StatusBadge label="Fase 1 - Base Arquitectónica" variant="accent" size="sm" />
        </div>

        <div>
          <h2 className="text-[16px] font-semibold text-raven-text">
            Módulo: {moduleItem.label}
          </h2>
          <p className="text-[12.5px] text-raven-muted mt-1 leading-relaxed">
            {moduleItem.description} Este módulo cuenta con sus contratos de dominio
            preparados para la integración progresiva con ADB y scrcpy en las siguientes
            fases.
          </p>
        </div>

        {backendHealth && (
          <div className="rounded-lg bg-raven-elevated border border-raven-border p-3 text-[11.5px] space-y-1 font-mono text-raven-muted">
            <div>
              Backend Rust: <span className="text-raven-text">{backendHealth.appName} v{backendHealth.version}</span>
            </div>
            <div>
              Estado IPC: <span className="text-raven-success">Conectado</span>
            </div>
            <div>
              Ejecución de procesos externos:{" "}
              <span className="text-raven-gold">
                {backendHealth.processSubsystem.executionEnabled ? "Activa" : "Deshabilitada en Fase 1"}
              </span>
            </div>
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onReturnDashboard("dashboard")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-raven-accent hover:bg-raven-accent/90 text-[#0A0A0D] font-semibold text-[12px] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al Dashboard</span>
          </button>
        </div>
      </PanelCard>
    </div>
  );
}
