import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderArchive,
  Image as ImageIcon,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
  Trash2,
  Wrench,
  Zap,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import { diagnosticsIpcService } from "../../../services/ipc/diagnosticsIpc.service";
import { toolsIpcService } from "../../../services/ipc/toolsIpc.service";
import type {
  JunkCleanResult,
  MediaRescueScanResult,
  SystemDiagnosticsSnapshot,
  ToolActionResult,
} from "../../../services/ipc/contracts";

interface DeviceToolsViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
  onNavigateToFiles?: () => void;
}

export function DeviceToolsView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
  onNavigateToFiles,
}: DeviceToolsViewProps) {
  // System diagnostics state
  const [diagnostics, setDiagnostics] = useState<SystemDiagnosticsSnapshot | null>(null);
  const [isLoadingDiagnostics, setIsLoadingDiagnostics] = useState<boolean>(false);

  // Rescue Media State
  const [isScanningMedia, setIsScanningMedia] = useState<boolean>(false);
  const [mediaRescueResult, setMediaRescueResult] = useState<MediaRescueScanResult | null>(null);

  // RAM Optimization State
  const [isOptimizingRam, setIsOptimizingRam] = useState<boolean>(false);
  const [ramResult, setRamResult] = useState<ToolActionResult | null>(null);

  // Junk Files Cleaning State
  const [isCleaningJunk, setIsCleaningJunk] = useState<boolean>(false);
  const [junkResult, setJunkResult] = useState<JunkCleanResult | null>(null);

  // Feedback notifications
  const [notification, setNotification] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const showNotification = (type: "success" | "error" | "info", text: string) => {
    setNotification({ type, text });
    setTimeout(() => {
      setNotification((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const fetchDiagnostics = async () => {
    if (!selectedSerial || !isDeviceAuthorized) return;
    setIsLoadingDiagnostics(true);
    try {
      const res = await diagnosticsIpcService.getDeviceDiagnostics(selectedSerial);
      if (res.ok) {
        setDiagnostics(res.data);
      }
    } finally {
      setIsLoadingDiagnostics(false);
    }
  };

  useEffect(() => {
    if (selectedSerial && isDeviceAuthorized) {
      void fetchDiagnostics();
    } else {
      setDiagnostics(null);
      setMediaRescueResult(null);
      setRamResult(null);
      setJunkResult(null);
    }
  }, [selectedSerial, isDeviceAuthorized]);

  // Handler: Scan Media for Rescue
  const handleScanMedia = async () => {
    if (!selectedSerial) {
      showNotification("error", "No hay dispositivo seleccionado.");
      return;
    }
    setIsScanningMedia(true);
    try {
      const res = await toolsIpcService.scanMediaRescue(selectedSerial);
      if (res.ok) {
        setMediaRescueResult(res.data);
        showNotification(
          "success",
          `Escaneo finalizado: ${res.data.photoCount} fotos y ${res.data.videoCount} videos detectados.`
        );
      } else {
        showNotification("error", res.error.message);
      }
    } finally {
      setIsScanningMedia(false);
    }
  };

  // Handler: Optimize RAM
  const handleOptimizeRam = async () => {
    if (!selectedSerial) {
      showNotification("error", "No hay dispositivo seleccionado.");
      return;
    }
    setIsOptimizingRam(true);
    try {
      const res = await toolsIpcService.optimizeMemory(selectedSerial);
      if (res.ok) {
        setRamResult(res.data);
        showNotification("success", res.data.message);
        void fetchDiagnostics();
      } else {
        showNotification("error", res.error.message);
      }
    } finally {
      setIsOptimizingRam(false);
    }
  };

  // Handler: Clean Junk Files
  const handleCleanJunk = async () => {
    if (!selectedSerial) {
      showNotification("error", "No hay dispositivo seleccionado.");
      return;
    }
    setIsCleaningJunk(true);
    try {
      const res = await toolsIpcService.cleanJunkFiles(selectedSerial);
      if (res.ok) {
        setJunkResult(res.data);
        showNotification("success", res.data.message);
        void fetchDiagnostics();
      } else {
        showNotification("error", res.error.message);
      }
    } finally {
      setIsCleaningJunk(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 p-6 max-w-7xl mx-auto w-full">
      {/* View Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-raven-border">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-raven-accent/15 border border-raven-accent/30 flex items-center justify-center text-raven-accent">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-raven-text tracking-tight">
                Mantenimiento y Rescate de Datos
              </h1>
              <p className="text-xs text-raven-muted mt-0.5">
                Optimización del sistema, limpieza residual y recuperación de archivos para terminales Android con pantalla operativa o dañada.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {selectedSerial ? (
            <div className="flex items-center gap-2 bg-raven-surface border border-raven-border px-3 py-1.5 rounded-lg text-xs font-mono text-raven-text">
              <Smartphone className="w-3.5 h-3.5 text-raven-accent" />
              <span>{deviceLabel || selectedSerial}</span>
              <StatusBadge
                variant={isDeviceAuthorized ? "success" : "neutral"}
                label={isDeviceAuthorized ? "Conectado" : "No autorizado"}
              />
            </div>
          ) : (
            <div className="text-xs text-raven-warning bg-raven-warning/10 border border-raven-warning/20 px-3 py-1.5 rounded-lg">
              Ningun dispositivo seleccionado
            </div>
          )}

          <button
            type="button"
            onClick={() => void fetchDiagnostics()}
            disabled={!selectedSerial || isLoadingDiagnostics}
            title="Actualizar métricas"
            className="p-2 rounded-lg bg-raven-elevated hover:bg-raven-border border border-raven-border text-raven-muted hover:text-raven-text transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingDiagnostics ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Global Notification Banner */}
      {notification && (
        <div
          className={`px-4 py-2.5 rounded-xl border flex items-center justify-between text-xs transition-all ${
            notification.type === "success"
              ? "bg-raven-success/10 border-raven-success/30 text-raven-success"
              : notification.type === "error"
              ? "bg-raven-error/10 border-raven-error/30 text-raven-error"
              : "bg-raven-accent/10 border-raven-accent/30 text-raven-accent"
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === "success" && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {notification.type === "error" && <AlertCircle className="w-4 h-4 shrink-0" />}
            {notification.type === "info" && <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span>{notification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-xs opacity-70 hover:opacity-100 cursor-pointer ml-2"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Main Grid: 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CARD 1: Rescate de Medios y Fotos (Especial Pantalla Rota) */}
        <PanelCard
          title="Rescate de Medios (Especial Pantalla Rota)"
          icon={<FolderArchive className="w-4 h-4" />}
          headerRight={
            <span className="text-[11px] font-mono text-raven-accent bg-raven-accent/10 px-2 py-0.5 rounded-sm border border-raven-accent/20">
              Recuperacion Directa
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-raven-text/80 leading-relaxed">
              Si la pantalla táctil de tu dispositivo no funciona o está completamente destruida, esta herramienta realiza un escaneo profundo de imágenes y vídeos en almacenamiento interno (<span className="font-mono text-raven-accent">/sdcard/DCIM</span>, <span className="font-mono text-raven-accent">Pictures</span>, <span className="font-mono text-raven-accent">Download</span>) sin requerir interacción física en el teléfono.
            </p>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleScanMedia()}
                disabled={!selectedSerial || isScanningMedia}
                className="px-4 py-2 rounded-lg bg-raven-accent hover:bg-raven-accent/90 text-raven-bg font-semibold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-40 shadow-sm"
              >
                {isScanningMedia ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Escaneando almacenamiento...</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Escanear Fotos y Videos</span>
                  </>
                )}
              </button>

              {mediaRescueResult && onNavigateToFiles && (
                <button
                  type="button"
                  onClick={onNavigateToFiles}
                  className="px-3.5 py-2 rounded-lg bg-raven-elevated hover:bg-raven-border border border-raven-border text-raven-text text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Abrir en Explorador de Archivos</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Scan Results View */}
            {mediaRescueResult && (
              <div className="mt-2 bg-raven-bg border border-raven-border rounded-xl p-4 flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-raven-surface border border-raven-border/80 rounded-lg p-3 flex flex-col">
                    <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                      Fotos Detectadas
                    </span>
                    <span className="text-lg font-bold text-raven-text font-mono mt-1">
                      {mediaRescueResult.photoCount}
                    </span>
                  </div>

                  <div className="bg-raven-surface border border-raven-border/80 rounded-lg p-3 flex flex-col">
                    <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                      Videos Detectados
                    </span>
                    <span className="text-lg font-bold text-raven-text font-mono mt-1">
                      {mediaRescueResult.videoCount}
                    </span>
                  </div>

                  <div className="bg-raven-surface border border-raven-border/80 rounded-lg p-3 flex flex-col">
                    <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                      Total Archivos
                    </span>
                    <span className="text-lg font-bold text-raven-accent font-mono mt-1">
                      {mediaRescueResult.totalCount}
                    </span>
                  </div>
                </div>

                {mediaRescueResult.directoriesScanned.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-1">
                    <span className="text-[11px] font-medium text-raven-muted">
                      Directorios escaneados:
                    </span>
                    <div className="bg-raven-panel border border-raven-border rounded-lg p-2.5 max-h-36 overflow-y-auto font-mono text-[10px] text-raven-text/80 space-y-1">
                      {mediaRescueResult.directoriesScanned.map((dir: string, idx: number) => (
                        <div key={idx} className="truncate hover:text-raven-accent transition-colors">
                          {dir}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </PanelCard>

        {/* CARD 2: Optimizador de Memoria RAM */}
        <PanelCard
          title="Optimizador de Memoria RAM"
          icon={<Zap className="w-4 h-4" />}
          headerRight={
            <span className="text-[11px] font-mono text-raven-success bg-raven-success/10 px-2 py-0.5 rounded-sm border border-raven-success/20">
              Rendimiento
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-raven-text/80 leading-relaxed">
              Fuerza la recolección de memoria y poda las aplicaciones en segundo plano inactivas mediante el subsistema de gestión de memoria de Android (<span className="font-mono text-raven-accent">trim-memory</span> / <span className="font-mono text-raven-accent">drop-caches</span>) para recuperar fluidez y evitar cierres forzosos.
            </p>

            {diagnostics?.memory && (
              <div className="bg-raven-bg border border-raven-border rounded-xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-raven-muted">Estado actual de RAM</span>
                  <span className="font-mono font-medium text-raven-text">
                    {((diagnostics.memory.ramUsedKb * 1024) / (1024 * 1024 * 1024)).toFixed(2)} GB /{" "}
                    {((diagnostics.memory.ramTotalKb * 1024) / (1024 * 1024 * 1024)).toFixed(2)} GB (
                    {diagnostics.memory.ramPercentUsed.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-raven-border h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      diagnostics.memory.ramPercentUsed > 85
                        ? "bg-raven-error"
                        : diagnostics.memory.ramPercentUsed > 65
                        ? "bg-raven-warning"
                        : "bg-raven-accent"
                    }`}
                    style={{ width: `${diagnostics.memory.ramPercentUsed}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleOptimizeRam()}
                disabled={!selectedSerial || isOptimizingRam}
                className="px-4 py-2 rounded-lg bg-raven-accent/20 hover:bg-raven-accent/30 border border-raven-accent/40 text-raven-accent font-semibold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-40"
              >
                {isOptimizingRam ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Optimizando memoria RAM...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5" />
                    <span>Liberar y Optimizar RAM</span>
                  </>
                )}
              </button>
            </div>

            {ramResult && (
              <div className="bg-raven-success/10 border border-raven-success/30 rounded-xl p-3 flex items-center gap-3 text-raven-success">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold text-xs">{ramResult.message}</span>
                  <span className="text-[11px] opacity-80 font-mono">
                    Accion: {ramResult.action}
                  </span>
                </div>
              </div>
            )}
          </div>
        </PanelCard>

        {/* CARD 3: Limpieza de Archivos Basura y Residuales */}
        <PanelCard
          title="Limpieza de Archivos Residuales"
          icon={<Trash2 className="w-4 h-4" />}
          headerRight={
            <span className="text-[11px] font-mono text-raven-warning bg-raven-warning/10 px-2 py-0.5 rounded-sm border border-raven-warning/20">
              Espacio Libre
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-raven-text/80 leading-relaxed">
              Detecta y elimina archivos residuales inútiles en carpetas de descarga temporales, instaladores <span className="font-mono text-raven-accent">.apk</span> obsoletos y archivos de registro huérfanos (<span className="font-mono text-raven-accent">.log</span>, <span className="font-mono text-raven-accent">.tmp</span>) para recuperar almacenamiento sin tocar tus datos personales.
            </p>

            {diagnostics?.storage && (
              <div className="bg-raven-bg border border-raven-border rounded-xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-raven-muted">Almacenamiento Interno (/data)</span>
                  <span className="font-mono font-medium text-raven-text">
                    {(diagnostics.storage.dataUsedBytes / (1024 * 1024 * 1024)).toFixed(2)} GB /{" "}
                    {(diagnostics.storage.dataTotalBytes / (1024 * 1024 * 1024)).toFixed(2)} GB (
                    {diagnostics.storage.dataPercentUsed.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-raven-border h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      diagnostics.storage.dataPercentUsed > 90
                        ? "bg-raven-error"
                        : "bg-raven-warning"
                    }`}
                    style={{ width: `${diagnostics.storage.dataPercentUsed}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleCleanJunk()}
                disabled={!selectedSerial || isCleaningJunk}
                className="px-4 py-2 rounded-lg bg-raven-warning/20 hover:bg-raven-warning/30 border border-raven-warning/40 text-raven-warning font-semibold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-40"
              >
                {isCleaningJunk ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Limpiando residuos...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Ejecutar Limpieza Profunda</span>
                  </>
                )}
              </button>
            </div>

            {junkResult && (
              <div className="bg-raven-success/10 border border-raven-success/30 rounded-xl p-3 flex items-center gap-3 text-raven-success">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold text-xs">{junkResult.message}</span>
                  <span className="text-[11px] opacity-80 font-mono">
                    Archivos purgados: {junkResult.cleanedItems} en {junkResult.durationMs} ms
                  </span>
                </div>
              </div>
            )}
          </div>
        </PanelCard>

        {/* CARD 4: Inspección Física y Hardware del Panel */}
        <PanelCard
          title="Inspección Física y Hardware de Pantalla"
          icon={<Monitor className="w-4 h-4" />}
          headerRight={
            <span className="text-[11px] font-mono text-raven-muted bg-raven-elevated px-2 py-0.5 rounded-sm border border-raven-border">
              Especificaciones
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-3 text-xs">
            <p className="text-raven-text/80 leading-relaxed">
              Consulta directamente los parámetros de hardware del display y panel reportados por el controlador gráfico de Android, útil para verificar integridad en dispositivos sin respuesta táctil.
            </p>

            <div className="grid grid-cols-2 gap-2.5 mt-1">
              <div className="bg-raven-bg border border-raven-border rounded-xl p-3 flex flex-col">
                <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                  Resolución Física del Panel
                </span>
                <span className="text-sm font-bold text-raven-text font-mono mt-1">
                  {diagnostics?.display
                    ? `${diagnostics.display.physicalWidth} x ${diagnostics.display.physicalHeight} px`
                    : "Consultando..."}
                </span>
                <span className="text-[10px] text-raven-accent mt-0.5">
                  Panel nativo de alta resolución
                </span>
              </div>

              <div className="bg-raven-bg border border-raven-border rounded-xl p-3 flex flex-col">
                <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                  Densidad de Píxeles
                </span>
                <span className="text-sm font-bold text-raven-text font-mono mt-1">
                  {diagnostics?.display?.physicalDensityDpi
                    ? `${diagnostics.display.physicalDensityDpi} DPI`
                    : "No disponible"}
                </span>
                <span className="text-[10px] text-raven-muted mt-0.5">
                  Densidad de pantalla
                </span>
              </div>

              <div className="bg-raven-bg border border-raven-border rounded-xl p-3 flex flex-col">
                <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                  Plataforma SoC / CPU
                </span>
                <span className="text-sm font-bold text-raven-text font-mono mt-1 truncate">
                  {diagnostics?.socPlatform || diagnostics?.cpuAbi || "Android Linux"}
                </span>
                <span className="text-[10px] text-raven-muted mt-0.5 font-mono">
                  {diagnostics?.cpuAbi || "arm64-v8a"}
                </span>
              </div>

              <div className="bg-raven-bg border border-raven-border rounded-xl p-3 flex flex-col">
                <span className="text-[10px] text-raven-muted uppercase tracking-wider font-semibold">
                  Estado de Batería
                </span>
                <span className="text-sm font-bold text-raven-text font-mono mt-1">
                  {diagnostics?.battery
                    ? `${diagnostics.battery.level}% (${diagnostics.battery.status})`
                    : "Consultando..."}
                </span>
                <span className="text-[10px] text-raven-muted mt-0.5">
                  {diagnostics?.battery?.temperatureCelsius
                    ? `Temp: ${diagnostics.battery.temperatureCelsius.toFixed(1)} °C`
                    : "Normal"}
                </span>
              </div>
            </div>

            {diagnostics?.uptimeFormatted && (
              <div className="flex items-center justify-between text-[11px] text-raven-muted bg-raven-bg px-3 py-2 rounded-lg border border-raven-border mt-1">
                <span>Tiempo activo del sistema (Uptime):</span>
                <span className="font-mono text-raven-text font-medium">{diagnostics.uptimeFormatted}</span>
              </div>
            )}
          </div>
        </PanelCard>
      </div>
    </div>
  );
}
