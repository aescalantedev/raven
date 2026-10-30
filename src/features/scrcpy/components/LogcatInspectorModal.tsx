import { useState } from "react";
import { Download, FileText, Loader2, RefreshCw, Search, X } from "lucide-react";
import type { LogcatDumpResult } from "../../../services/ipc/contracts";

interface LogcatInspectorModalProps {
  selectedSerial: string | null;
  logcatResult: LogcatDumpResult | null;
  isLoading: boolean;
  linesLimit: number;
  onChangeLinesLimit: (lines: number) => void;
  onRefresh: () => void;
  onClose: () => void;
}

/**
 * Live Logcat dump modal viewer with real-time text filter and export capability.
 */
export function LogcatInspectorModal({
  selectedSerial,
  logcatResult,
  isLoading,
  linesLimit,
  onChangeLinesLimit,
  onRefresh,
  onClose,
}: LogcatInspectorModalProps) {
  const [filterText, setFilterText] = useState<string>("");

  const handleDownload = () => {
    if (!logcatResult) return;
    const blob = new Blob([logcatResult.lines.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `logcat_${selectedSerial || "device"}_${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredLines = (logcatResult?.lines || []).filter((line) =>
    !filterText || line.toLowerCase().includes(filterText.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[85vh] bg-raven-panel border border-raven-border rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-raven-border flex items-center justify-between gap-3 bg-raven-surface shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-raven-accent/15 border border-raven-accent/30 flex items-center justify-center text-raven-accent">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-raven-text">
                Inspector Logcat
              </h3>
              <p className="text-[11px] text-raven-muted font-mono">
                {selectedSerial ?? "Sin dispositivo"} &middot; {logcatResult?.lineCount ?? 0} lineas capturadas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={linesLimit}
              onChange={(e) => onChangeLinesLimit(Number(e.target.value))}
              className="px-2.5 py-1 text-xs bg-raven-elevated border border-raven-border rounded-md text-raven-text focus:outline-hidden focus:border-raven-accent cursor-pointer"
            >
              <option value={100}>100 lineas</option>
              <option value={250}>250 lineas</option>
              <option value={500}>500 lineas</option>
              <option value={1000}>1000 lineas</option>
            </select>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="Actualizar logcat"
              className="px-2.5 py-1 rounded-md bg-raven-elevated hover:bg-raven-border border border-raven-border text-xs text-raven-text flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>Refrescar</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!logcatResult}
              title="Descargar archivo de texto"
              className="px-2.5 py-1 rounded-md bg-raven-elevated hover:bg-raven-border border border-raven-border text-xs text-raven-text flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md hover:bg-raven-elevated text-raven-muted hover:text-raven-text transition-colors cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-2.5 bg-raven-bg border-b border-raven-border flex items-center gap-3 shrink-0">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-raven-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filtrar por texto, tag (ej. AndroidRuntime), PID..."
              className="w-full bg-raven-panel border border-raven-border rounded-md pl-8 pr-3 py-1 text-xs text-raven-text placeholder:text-raven-muted focus:outline-hidden focus:border-raven-accent font-mono"
            />
          </div>
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText("")}
              className="text-xs text-raven-muted hover:text-raven-text cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Log Content Area */}
        <div className="flex-1 overflow-auto p-4 bg-raven-bg font-mono text-[11px] leading-relaxed text-raven-text/90 select-text">
          {isLoading ? (
            <div className="h-48 flex items-center justify-center gap-2 text-raven-muted">
              <Loader2 className="w-5 h-5 animate-spin text-raven-accent" />
              <span>Cargando buffer de logcat desde el dispositivo...</span>
            </div>
          ) : !logcatResult ? (
            <div className="h-48 flex flex-col items-center justify-center text-raven-muted">
              <FileText className="w-8 h-8 opacity-40 mb-2" />
              <span>No hay logs cargados. Presiona Refrescar para leer el buffer.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {filteredLines.map((line: string, idx: number) => {
                const isError =
                  line.includes(" E ") ||
                  line.includes("FATAL") ||
                  line.includes("Error");
                const isWarn = line.includes(" W ");
                const isInfo = line.includes(" I ");
                return (
                  <div
                    key={idx}
                    className={`px-1.5 py-0.5 rounded-xs transition-colors hover:bg-raven-surface ${
                      isError
                        ? "text-raven-error bg-raven-error/5"
                        : isWarn
                        ? "text-raven-warning bg-raven-warning/5"
                        : isInfo
                        ? "text-sky-300"
                        : "text-raven-text/80"
                    }`}
                  >
                    {line}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
