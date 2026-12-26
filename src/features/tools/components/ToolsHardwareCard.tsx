import { Monitor } from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import type { SystemDiagnosticsSnapshot } from "../../../services/ipc/contracts";

interface ToolsHardwareCardProps {
  diagnostics: SystemDiagnosticsSnapshot | null;
}

export function ToolsHardwareCard({ diagnostics }: ToolsHardwareCardProps) {
  return (
    <PanelCard
      title="Inspección Física y Hardware de Pantalla"
      icon={<Monitor className="w-4 h-4" />}
      headerRight={
        <span className="text-[10.5px] font-mono text-m3-on-surface-variant bg-m3-surface-container-high px-2.5 py-0.5 rounded-full border border-m3-outline-variant/60">
          Especificaciones
        </span>
      }
      className="flex flex-col"
    >
      <div className="flex flex-col gap-3 text-xs">
        <p className="text-m3-on-surface-variant leading-relaxed">
          Parámetros de hardware del display y controlador gráfico reportados por
          Android.
        </p>

        <div className="grid grid-cols-2 gap-2.5 mt-1">
          <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3 flex flex-col">
            <span className="text-[10px] text-m3-on-surface-variant uppercase tracking-wider font-semibold">
              Resolución Física
            </span>
            <span className="text-sm font-bold text-m3-on-surface font-mono mt-1">
              {diagnostics?.display
                ? `${diagnostics.display.physicalWidth} x ${diagnostics.display.physicalHeight} px`
                : "Consultando..."}
            </span>
            <span className="text-[10px] text-m3-primary mt-0.5">
              Panel nativo
            </span>
          </div>

          <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3 flex flex-col">
            <span className="text-[10px] text-m3-on-surface-variant uppercase tracking-wider font-semibold">
              Densidad de Píxeles
            </span>
            <span className="text-sm font-bold text-m3-on-surface font-mono mt-1">
              {diagnostics?.display?.physicalDensityDpi
                ? `${diagnostics.display.physicalDensityDpi} DPI`
                : "No disponible"}
            </span>
            <span className="text-[10px] text-m3-on-surface-variant mt-0.5">
              Densidad de pantalla
            </span>
          </div>

          <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3 flex flex-col">
            <span className="text-[10px] text-m3-on-surface-variant uppercase tracking-wider font-semibold">
              Plataforma SoC / CPU
            </span>
            <span className="text-sm font-bold text-m3-on-surface font-mono mt-1 truncate">
              {diagnostics?.socPlatform || diagnostics?.cpuAbi || "Android Linux"}
            </span>
            <span className="text-[10px] text-m3-on-surface-variant mt-0.5 font-mono">
              {diagnostics?.cpuAbi || "arm64-v8a"}
            </span>
          </div>

          <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3 flex flex-col">
            <span className="text-[10px] text-m3-on-surface-variant uppercase tracking-wider font-semibold">
              Estado de Batería
            </span>
            <span className="text-sm font-bold text-m3-on-surface font-mono mt-1">
              {diagnostics?.battery
                ? `${diagnostics.battery.level}% (${diagnostics.battery.status})`
                : "Consultando..."}
            </span>
            <span className="text-[10px] text-m3-on-surface-variant mt-0.5">
              {diagnostics?.battery?.temperatureCelsius
                ? `Temp: ${diagnostics.battery.temperatureCelsius.toFixed(1)} °C`
                : "Normal"}
            </span>
          </div>
        </div>

        {diagnostics?.uptimeFormatted && (
          <div className="flex items-center justify-between text-[11px] text-m3-on-surface-variant bg-m3-surface/75 px-3.5 py-2 rounded-full border border-m3-outline-variant/60 mt-1">
            <span>Tiempo activo del sistema (Uptime):</span>
            <span className="font-mono text-m3-on-surface font-medium">
              {diagnostics.uptimeFormatted}
            </span>
          </div>
        )}
      </div>
    </PanelCard>
  );
}
