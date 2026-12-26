import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderArchive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  Zap,
} from "lucide-react";
import { PanelCard } from "../../../core/components/PanelCard";
import { useDeviceTools } from "../hooks/useDeviceTools";
import { ToolsFastbootCard } from "./ToolsFastbootCard";
import { ToolsHardwareCard } from "./ToolsHardwareCard";

interface DeviceToolsViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
  onNavigateToFiles?: () => void;
}

export function DeviceToolsView({
  selectedSerial,
  isDeviceAuthorized,
  onNavigateToFiles,
}: DeviceToolsViewProps) {
  const tools = useDeviceTools({ selectedSerial, isDeviceAuthorized });
  const canRun = Boolean(selectedSerial && isDeviceAuthorized);

  return (
    <div className="h-full w-full overflow-y-auto raven-scroll pr-1 pb-4 flex flex-col gap-4">
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <p className="text-xs text-m3-on-surface-variant">
          Optimización del sistema, limpieza residual y recuperación de medios
          para terminales Android.
        </p>
        <button
          type="button"
          onClick={() => void tools.fetchDiagnostics()}
          disabled={!canRun || tools.isLoadingDiagnostics}
          aria-label="Actualizar métricas"
          title="Actualizar métricas"
          className="px-3.5 py-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 text-xs text-m3-on-surface flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${tools.isLoadingDiagnostics ? "animate-spin text-m3-primary" : ""}`}
          />
          <span>Actualizar métricas</span>
        </button>
      </div>

      {/* Global Notification Banner */}
      {tools.notification && (
        <div
          className={`px-4 py-2.5 rounded-2xl border flex items-center justify-between text-xs shrink-0 ${
            tools.notification.type === "success"
              ? "bg-raven-success/10 border-raven-success/30 text-raven-success"
              : tools.notification.type === "error"
                ? "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
                : "bg-m3-primary-container/50 border-m3-primary/30 text-m3-on-surface"
          }`}
        >
          <div className="flex items-center gap-2">
            {tools.notification.type === "success" && (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            {tools.notification.type === "error" && (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {tools.notification.type === "info" && (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{tools.notification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => tools.setNotification(null)}
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer ml-2"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Main Grid: 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* CARD 1: Rescate de Medios */}
        <PanelCard
          title="Rescate de Medios (Especial Pantalla Rota)"
          icon={<FolderArchive className="w-4 h-4" />}
          headerRight={
            <span className="text-[10.5px] font-mono text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">
              Recuperación Directa
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-m3-on-surface-variant leading-relaxed">
              Escaneo profundo de imágenes y vídeos en almacenamiento interno (
              <span className="font-mono text-m3-primary">/sdcard/DCIM</span>,{" "}
              <span className="font-mono text-m3-primary">Pictures</span>,{" "}
              <span className="font-mono text-m3-primary">Download</span>) sin
              requerir interacción táctil en el teléfono.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void tools.handleScanMedia()}
                disabled={!canRun || tools.isScanningMedia}
                className="px-4 py-2 rounded-full bg-m3-primary text-m3-on-primary font-semibold text-xs flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-40"
              >
                {tools.isScanningMedia ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Escaneando...</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Escanear Fotos y Videos</span>
                  </>
                )}
              </button>

              {tools.mediaRescueResult && onNavigateToFiles && (
                <button
                  type="button"
                  onClick={onNavigateToFiles}
                  className="px-3.5 py-2 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant text-m3-on-surface text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Abrir en Archivos</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {tools.mediaRescueResult && (
              <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3.5 flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="bg-m3-surface-container-high rounded-xl p-2.5 flex flex-col">
                    <span className="text-[10px] text-m3-on-surface-variant uppercase font-semibold">
                      Fotos
                    </span>
                    <span className="text-base font-bold text-m3-on-surface font-mono mt-0.5">
                      {tools.mediaRescueResult.photoCount}
                    </span>
                  </div>
                  <div className="bg-m3-surface-container-high rounded-xl p-2.5 flex flex-col">
                    <span className="text-[10px] text-m3-on-surface-variant uppercase font-semibold">
                      Videos
                    </span>
                    <span className="text-base font-bold text-m3-on-surface font-mono mt-0.5">
                      {tools.mediaRescueResult.videoCount}
                    </span>
                  </div>
                  <div className="bg-m3-surface-container-high rounded-xl p-2.5 flex flex-col">
                    <span className="text-[10px] text-m3-on-surface-variant uppercase font-semibold">
                      Total
                    </span>
                    <span className="text-base font-bold text-m3-primary font-mono mt-0.5">
                      {tools.mediaRescueResult.totalCount}
                    </span>
                  </div>
                </div>

                {tools.mediaRescueResult.directoriesScanned.length > 0 && (
                  <div className="bg-m3-surface-container-low border border-m3-outline-variant/50 rounded-xl p-2.5 max-h-28 overflow-y-auto raven-scroll font-mono text-[10px] text-m3-on-surface-variant space-y-1">
                    {tools.mediaRescueResult.directoriesScanned.map(
                      (dir, idx) => (
                        <div key={idx} className="truncate">
                          {dir}
                        </div>
                      ),
                    )}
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
            <span className="text-[10.5px] font-mono text-raven-success bg-raven-success/15 px-2.5 py-0.5 rounded-full">
              Rendimiento
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-m3-on-surface-variant leading-relaxed">
              Fuerza la recolección de memoria y poda aplicaciones inactivas
              mediante Android (<span className="font-mono text-m3-primary">trim-memory</span> /{" "}
              <span className="font-mono text-m3-primary">drop-caches</span>).
            </p>

            {tools.diagnostics?.memory && (
              <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-m3-on-surface-variant">
                    Estado actual de RAM
                  </span>
                  <span className="font-mono font-medium text-m3-on-surface">
                    {(
                      tools.diagnostics.memory.ramUsedKb /
                      (1024 * 1024)
                    ).toFixed(2)}{" "}
                    GB /{" "}
                    {(
                      tools.diagnostics.memory.ramTotalKb /
                      (1024 * 1024)
                    ).toFixed(2)}{" "}
                    GB ({tools.diagnostics.memory.ramPercentUsed.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-m3-surface-container-highest h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      tools.diagnostics.memory.ramPercentUsed > 85
                        ? "bg-m3-error"
                        : tools.diagnostics.memory.ramPercentUsed > 65
                          ? "bg-m3-tertiary"
                          : "bg-m3-primary"
                    }`}
                    style={{
                      width: `${tools.diagnostics.memory.ramPercentUsed}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div>
              <button
                type="button"
                onClick={() => void tools.handleOptimizeRam()}
                disabled={!canRun || tools.isOptimizingRam}
                className="px-4 py-2 rounded-full bg-m3-primary-container hover:opacity-90 border border-m3-primary/30 text-m3-on-primary-container font-semibold text-xs flex items-center gap-2 transition-opacity cursor-pointer disabled:opacity-40"
              >
                {tools.isOptimizingRam ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Optimizando RAM...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5" />
                    <span>Liberar y Optimizar RAM</span>
                  </>
                )}
              </button>
            </div>

            {tools.ramResult && (
              <div className="bg-raven-success/10 border border-raven-success/30 rounded-2xl p-3 flex items-center gap-3 text-raven-success">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold text-xs">
                    {tools.ramResult.message}
                  </span>
                  <span className="text-[11px] opacity-80 font-mono">
                    Acción: {tools.ramResult.action}
                  </span>
                </div>
              </div>
            )}
          </div>
        </PanelCard>

        {/* CARD 3: Limpieza de Archivos Residuales */}
        <PanelCard
          title="Limpieza de Archivos Residuales"
          icon={<Trash2 className="w-4 h-4" />}
          headerRight={
            <span className="text-[10.5px] font-mono text-m3-on-tertiary-container bg-m3-tertiary-container px-2.5 py-0.5 rounded-full">
              Espacio Libre
            </span>
          }
          className="flex flex-col"
        >
          <div className="flex flex-col gap-4 text-xs">
            <p className="text-m3-on-surface-variant leading-relaxed">
              Elimina archivos temporales, instaladores{" "}
              <span className="font-mono text-m3-primary">.apk</span> obsoletos
              y registros huérfanos (
              <span className="font-mono text-m3-primary">.log</span>,{" "}
              <span className="font-mono text-m3-primary">.tmp</span>) sin tocar
              tus datos personales.
            </p>

            {tools.diagnostics?.storage && (
              <div className="bg-m3-surface/75 border border-m3-outline-variant/60 rounded-2xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-m3-on-surface-variant">
                    Almacenamiento Interno (/data)
                  </span>
                  <span className="font-mono font-medium text-m3-on-surface">
                    {(
                      tools.diagnostics.storage.dataUsedBytes /
                      (1024 * 1024 * 1024)
                    ).toFixed(2)}{" "}
                    GB /{" "}
                    {(
                      tools.diagnostics.storage.dataTotalBytes /
                      (1024 * 1024 * 1024)
                    ).toFixed(2)}{" "}
                    GB ({tools.diagnostics.storage.dataPercentUsed.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-m3-surface-container-highest h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      tools.diagnostics.storage.dataPercentUsed > 90
                        ? "bg-m3-error"
                        : "bg-m3-tertiary"
                    }`}
                    style={{
                      width: `${tools.diagnostics.storage.dataPercentUsed}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div>
              <button
                type="button"
                onClick={() => void tools.handleCleanJunk()}
                disabled={!canRun || tools.isCleaningJunk}
                className="px-4 py-2 rounded-full bg-m3-tertiary-container hover:opacity-90 border border-m3-tertiary/30 text-m3-on-tertiary-container font-semibold text-xs flex items-center gap-2 transition-opacity cursor-pointer disabled:opacity-40"
              >
                {tools.isCleaningJunk ? (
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

            {tools.junkResult && (
              <div className="bg-raven-success/10 border border-raven-success/30 rounded-2xl p-3 flex items-center gap-3 text-raven-success">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold text-xs">
                    {tools.junkResult.message}
                  </span>
                  <span className="text-[11px] opacity-80 font-mono">
                    Archivos purgados: {tools.junkResult.cleanedItems} en{" "}
                    {tools.junkResult.durationMs} ms
                  </span>
                </div>
              </div>
            )}
          </div>
        </PanelCard>

        {/* CARD 4: Hardware Specs */}
        <ToolsHardwareCard diagnostics={tools.diagnostics} />

        {/* CARD 5: Fastboot / Bootloader USB */}
        <ToolsFastbootCard />
      </div>
    </div>
  );
}
