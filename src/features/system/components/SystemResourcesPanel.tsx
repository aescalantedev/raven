import { Cpu, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import { RAVEN_TOKENS } from "../../../core/theme/tokens";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";
import type { SystemDiagnosticsSnapshot } from "../../../services/ipc/contracts";
import type { ResourceMetricGauge } from "../models/system.model";

interface SystemResourcesPanelProps {
  selectedSerial?: string | null;
  batteryLevel?: number | null;
  isCharging?: boolean | null;
  isDeviceAuthorized?: boolean;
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

function formatGigabytes(bytes: number): string {
  const gb = bytes / (1024 * 1024 * 1024);
  return `${gb.toFixed(1)} GB`;
}

function formatKbToGb(kb: number): string {
  const gb = kb / (1024 * 1024);
  return `${gb.toFixed(1)} GB`;
}

export function SystemResourcesPanel({
  selectedSerial = null,
  batteryLevel = null,
  isCharging = null,
  isDeviceAuthorized = false,
}: SystemResourcesPanelProps) {
  const [diagnostics, setDiagnostics] =
    useState<SystemDiagnosticsSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const fetchDiagnostics = useCallback(async () => {
    if (!selectedSerial || !isDeviceAuthorized) {
      setDiagnostics(null);
      return;
    }
    setIsLoading(true);
    const res = await diagnosticsIpcService.getDeviceDiagnostics(selectedSerial);
    setIsLoading(false);
    if (res.ok) {
      setDiagnostics(res.data);
    }
  }, [selectedSerial, isDeviceAuthorized]);

  useEffect(() => {
    void fetchDiagnostics();
  }, [fetchDiagnostics]);

  const radius = 26;
  const circumference = 2 * Math.PI * radius;

  // 1. Battery Metric
  const currentBatteryLevel =
    diagnostics?.battery?.level ?? batteryLevel ?? null;
  const currentCharging =
    diagnostics?.battery?.isCharging ?? isCharging ?? null;
  const hasBattery =
    isDeviceAuthorized &&
    currentBatteryLevel !== null &&
    currentBatteryLevel !== undefined;

  let batterySublabel = "Sin datos";
  if (hasBattery) {
    if (diagnostics?.battery?.temperatureCelsius) {
      batterySublabel = `${diagnostics.battery.temperatureCelsius.toFixed(1)} °C`;
    } else {
      batterySublabel = currentCharging ? "Cargando" : "En descarga";
    }
  }

  // 2. RAM Metric
  const hasRam = Boolean(diagnostics?.memory);
  const ramPct = diagnostics?.memory?.ramPercentUsed ?? null;
  const ramSublabel = diagnostics?.memory
    ? `${formatKbToGb(diagnostics.memory.ramUsedKb)} / ${formatKbToGb(diagnostics.memory.ramTotalKb)}`
    : "Sin datos";

  // 3. Storage Metric
  const hasStorage = Boolean(diagnostics?.storage);
  const storagePct = diagnostics?.storage?.dataPercentUsed ?? null;
  const storageSublabel = diagnostics?.storage
    ? `${formatGigabytes(diagnostics.storage.dataUsedBytes)} / ${formatGigabytes(diagnostics.storage.dataTotalBytes)}`
    : "Sin datos";

  const metrics: ResourceMetricGauge[] = [
    {
      id: "battery",
      label: "Batería",
      percentage: hasBattery ? currentBatteryLevel : null,
      sublabel: batterySublabel,
      tone: hasBattery
        ? currentBatteryLevel < 20
          ? "warning"
          : "success"
        : "neutral",
    },
    {
      id: "ram",
      label: "RAM",
      percentage: hasRam ? ramPct : null,
      sublabel: ramSublabel,
      tone: hasRam
        ? (ramPct ?? 0) > 85
          ? "warning"
          : "accent"
        : "neutral",
    },
    {
      id: "storage",
      label: "Almacenamiento",
      percentage: hasStorage ? storagePct : null,
      sublabel: storageSublabel,
      tone: hasStorage
        ? (storagePct ?? 0) > 90
          ? "warning"
          : "accent"
        : "neutral",
    },
  ];

  return (
    <PanelCard
      title="Recursos del sistema"
      icon={<Cpu className="w-4 h-4" />}
      headerRight={
        selectedSerial && isDeviceAuthorized ? (
          <button
            type="button"
            onClick={() => void fetchDiagnostics()}
            disabled={isLoading}
            title="Actualizar métricas de hardware"
            className="p-1 rounded-md bg-raven-elevated hover:bg-raven-surface border border-raven-border text-raven-muted hover:text-raven-text transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw
              className={`w-3 h-3 ${isLoading ? "animate-spin text-raven-accent" : ""}`}
            />
          </button>
        ) : null
      }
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
                      strokeDasharray={circumference}
                      strokeDashoffset={offset}
                      strokeLinecap="round"
                      className="transition-all duration-500 ease-out"
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  {metric.percentage !== null ? (
                    <span className="text-[12px] font-bold text-raven-text leading-none">
                      {metric.percentage}%
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-raven-muted leading-none">
                      --
                    </span>
                  )}
                </div>
              </div>

              <span className="text-[11.5px] font-medium text-raven-text mt-1">
                {metric.label}
              </span>
              <span
                className="text-[10px] text-raven-muted leading-tight truncate max-w-[85px] mt-0.5"
                title={metric.sublabel}
              >
                {metric.sublabel}
              </span>
            </div>
          );
        })}
      </div>
    </PanelCard>
  );
}
