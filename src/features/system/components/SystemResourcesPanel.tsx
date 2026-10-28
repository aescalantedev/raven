import { Cpu } from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { RAVEN_TOKENS } from "../../../core/theme/tokens";
import type { ResourceMetricGauge } from "../models/system.model";

interface SystemResourcesPanelProps {
  batteryLevel: number | null;
  isCharging: boolean | null;
  isDeviceAuthorized: boolean;
}

function getStrokeColor(tone: ResourceMetricGauge["tone"]): string {
  switch (tone) {
    case "success":
      return RAVEN_TOKENS.colors.success;
    case "warning":
      return RAVEN_TOKENS.colors.warning;
    case "accent":
      return RAVEN_TOKENS.colors.accent;
    case "neutral":
      return RAVEN_TOKENS.colors.border;
  }
}

export function SystemResourcesPanel({
  batteryLevel,
  isCharging,
  isDeviceAuthorized,
}: SystemResourcesPanelProps) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;

  const hasBattery =
    isDeviceAuthorized && batteryLevel !== null && batteryLevel !== undefined;

  const metrics: ResourceMetricGauge[] = [
    {
      id: "battery",
      label: "Batería",
      percentage: hasBattery ? batteryLevel : null,
      sublabel: hasBattery
        ? isCharging
          ? "Cargando"
          : "En descarga"
        : "Sin datos",
      tone: hasBattery
        ? batteryLevel < 20
          ? "warning"
          : "success"
        : "neutral",
    },
    {
      id: "ram",
      label: "RAM",
      percentage: null,
      sublabel: "Pendiente",
      tone: "neutral",
    },
    {
      id: "storage",
      label: "Almacenamiento",
      percentage: null,
      sublabel: "Pendiente",
      tone: "neutral",
    },
  ];

  return (
    <PanelCard
      title="Recursos del sistema"
      icon={<Cpu className="w-4 h-4" />}
      className="shrink-0"
      bodyClassName="pt-1 pb-3"
    >
      <div className="grid grid-cols-3 gap-2">
        {metrics.map((metric) => {
          const pct = metric.percentage ?? 0;
          const offset = circumference - (pct / 100) * circumference;
          const strokeColor = getStrokeColor(metric.tone);

          return (
            <div
              key={metric.id}
              className="flex flex-col items-center text-center"
            >
              <div className="relative w-16 h-16 flex items-center justify-center">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
                  <circle
                    cx="32"
                    cy="32"
                    r={radius}
                    fill="none"
                    stroke={RAVEN_TOKENS.colors.elevated}
                    strokeWidth="5"
                  />
                  {metric.percentage !== null && (
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={offset}
                    />
                  )}
                </svg>
                <span className="absolute text-[13px] font-semibold text-raven-text tabular-nums">
                  {metric.percentage !== null ? `${metric.percentage}%` : "--"}
                </span>
              </div>

              <div className="mt-1 text-[11.5px] font-medium text-raven-text leading-tight">
                {metric.label}
              </div>
              {metric.sublabel ? (
                <div className="text-[10px] text-raven-muted mt-0.5 tabular-nums">
                  {metric.sublabel}
                </div>
              ) : (
                <div className="h-[15px]" />
              )}
            </div>
          );
        })}
      </div>
    </PanelCard>
  );
}
