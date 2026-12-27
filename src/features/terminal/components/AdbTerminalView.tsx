import {
  AlertCircle,
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { useAdbTerminal } from "../hooks/useAdbTerminal";

interface AdbTerminalViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

const QUICK_COMMANDS = [
  { label: "devices", cmd: "adb devices -l" },
  { label: "battery", cmd: "adb shell dumpsys battery" },
  { label: "storage", cmd: "adb shell df -h /data" },
  { label: "display", cmd: "adb shell wm size" },
  { label: "density", cmd: "adb shell wm density" },
  { label: "version", cmd: "adb shell getprop ro.build.version.release" },
  { label: "memory", cmd: "adb shell cat /proc/meminfo" },
  { label: "uptime", cmd: "adb shell cat /proc/uptime" },
  { label: "help", cmd: "help" },
  { label: "clear", cmd: "clear" },
];

export function AdbTerminalView({ selectedSerial }: AdbTerminalViewProps) {
  const terminal = useAdbTerminal(selectedSerial);

  return (
    <div className="h-full w-full flex flex-col min-h-0 min-w-0 gap-3">
      {/* Quick commands & actions bar */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto raven-scroll py-0.5 text-xs min-w-0">
          <span className="text-m3-on-surface-variant flex items-center gap-1 text-[10.5px] uppercase tracking-wider shrink-0 font-semibold mr-1">
            <Sparkles className="w-3 h-3 text-m3-primary" />
            Atajos
          </span>
          {QUICK_COMMANDS.map((item) => (
            <button
              key={item.cmd}
              type="button"
              onClick={() => void terminal.handleRunCommand(item.cmd)}
              disabled={terminal.isExecuting}
              className="px-3 py-1 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 text-m3-on-surface hover:text-m3-primary text-[11px] font-mono transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => terminal.setUnrestrictedMode((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
              terminal.unrestrictedMode
                ? "bg-m3-error-container border-m3-error/40 text-m3-on-error-container"
                : "bg-m3-surface-container hover:bg-m3-surface-container-high border-m3-outline-variant/60 text-m3-on-surface-variant hover:text-m3-on-surface"
            }`}
            title="Habilitar comandos ADB libres bajo tu propia responsabilidad"
          >
            {terminal.unrestrictedMode ? (
              <ShieldAlert className="w-3.5 h-3.5" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-raven-success" />
            )}
            <span>
              {terminal.unrestrictedMode ? "Control Total: ON" : "Control Total"}
            </span>
          </button>

          <button
            type="button"
            onClick={terminal.handleCopyAll}
            disabled={terminal.history.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 text-xs text-m3-on-surface disabled:opacity-40 transition-colors cursor-pointer"
            title="Copiar historial de salida"
          >
            {terminal.copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-raven-success" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-m3-on-surface-variant" />
                <span>Copiar</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={terminal.handleClear}
            disabled={terminal.history.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 text-xs text-m3-on-surface disabled:opacity-40 transition-colors cursor-pointer"
            title="Limpiar consola"
          >
            <Trash2 className="w-3.5 h-3.5 text-m3-on-surface-variant" />
            <span>Limpiar</span>
          </button>
        </div>
      </div>

      {terminal.unrestrictedMode && (
        <div className="px-4 py-2 rounded-2xl bg-m3-error-container/50 border border-m3-error/40 flex items-center gap-2.5 text-[11.5px] text-m3-on-error-container shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0 text-m3-error" />
          <span>
            <strong>Control Total activado:</strong> Puedes ejecutar cualquier
            comando <span className="font-mono">adb</span> o{" "}
            <span className="font-mono">shell</span> (ej.{" "}
            <span className="font-mono">adb shell input text "154"</span>). Los
            cambios en el dispositivo son bajo tu propia responsabilidad.
          </span>
        </div>
      )}

      {/* Terminal Viewport */}
      <div
        onClick={() => terminal.inputRef.current?.focus()}
        className="flex-1 min-h-0 bg-m3-surface-container rounded-[24px] border border-m3-outline-variant/60 p-4 font-mono text-xs overflow-y-auto raven-scroll flex flex-col gap-3 cursor-text"
      >
        {terminal.history.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center text-center p-8">
            <Terminal className="w-10 h-10 text-m3-outline-variant mb-3" />
            <h3 className="text-sm font-semibold text-m3-on-surface mb-1">
              Consola ADB Lista
            </h3>
            <p className="text-xs text-m3-on-surface-variant max-w-md mb-4">
              Ejecuta comandos de diagnóstico o usa los atajos superiores. Los
              comandos están validados por una lista blanca de seguridad.
            </p>
            <div className="bg-m3-surface-container-high border border-m3-outline-variant/60 rounded-2xl p-3.5 text-left max-w-sm text-[11px] text-m3-on-surface-variant space-y-1">
              <div>
                <span className="text-m3-primary">adb devices -l</span> — Lista
                dispositivos
              </div>
              <div>
                <span className="text-m3-primary">adb shell dumpsys battery</span>{" "}
                — Batería
              </div>
              <div>
                <span className="text-m3-primary">adb shell df -h /data</span> —
                Almacenamiento
              </div>
              <div>
                <span className="text-m3-primary">adb shell wm size</span> —
                Resolución nativa
              </div>
              <div>
                <span className="text-m3-primary">help</span> — Comandos
                permitidos
              </div>
            </div>
          </div>
        ) : (
          terminal.history.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 pb-3 border-b border-m3-outline-variant/40"
            >
              <div className="flex items-center justify-between text-[11px] text-m3-on-surface-variant">
                <div className="flex items-center gap-2">
                  <span className="text-m3-primary font-semibold">$</span>
                  <span className="text-m3-on-surface font-medium">
                    {item.command}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[10px]">
                  {item.result?.durationMs !== undefined && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {item.result.durationMs}ms
                    </span>
                  )}
                  {item.result?.exitCode !== undefined &&
                    item.result?.exitCode !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono ${
                          item.result.exitCode === 0
                            ? "bg-raven-success/15 text-raven-success"
                            : "bg-m3-error-container text-m3-on-error-container"
                        }`}
                      >
                        exit {item.result.exitCode}
                      </span>
                    )}
                  <span className="opacity-75">{item.timestamp}</span>
                </div>
              </div>

              {item.result?.warning && (
                <div className="flex items-center gap-1.5 text-xs text-m3-on-tertiary-container bg-m3-tertiary-container/60 p-2 rounded-xl border border-m3-tertiary/30">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.result.warning}</span>
                </div>
              )}

              {item.result?.stdout && (
                <pre className="whitespace-pre-wrap text-m3-on-surface/90 leading-relaxed select-text overflow-x-auto">
                  {item.result.stdout}
                </pre>
              )}

              {item.result?.stderr && (
                <pre className="whitespace-pre-wrap text-m3-on-error-container leading-relaxed select-text overflow-x-auto bg-m3-error-container/40 p-2.5 rounded-xl border border-m3-error/30">
                  {item.result.stderr}
                </pre>
              )}

              {item.error && (
                <div className="flex items-center gap-2 text-xs text-m3-on-error-container bg-m3-error-container/50 p-2.5 rounded-xl border border-m3-error/30">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{item.error}</span>
                </div>
              )}
            </div>
          ))
        )}

        {terminal.isExecuting && (
          <div className="flex items-center gap-2 text-m3-primary text-xs py-2">
            <span className="w-2 h-2 rounded-full bg-m3-primary animate-ping" />
            <span>Ejecutando en el dispositivo...</span>
          </div>
        )}

        <div ref={terminal.terminalEndRef} />
      </div>

      {/* Command Input Box */}
      <div className="flex items-center gap-2 bg-m3-surface-container border border-m3-outline-variant/60 rounded-full px-4 py-2 focus-within:border-m3-primary transition-colors shrink-0">
        <span className="text-m3-primary font-mono font-semibold text-sm select-none">
          adb &gt;
        </span>
        <input
          ref={terminal.inputRef}
          type="text"
          value={terminal.inputCommand}
          onChange={(e) => terminal.setInputCommand(e.target.value)}
          onKeyDown={terminal.handleKeyDown}
          disabled={terminal.isExecuting}
          placeholder="Escribe un comando (ej: shell dumpsys battery, help, clear)..."
          className="flex-1 bg-transparent border-none outline-none font-mono text-xs text-m3-on-surface placeholder:text-m3-on-surface-variant/60"
        />
        <button
          type="button"
          onClick={() => void terminal.handleRunCommand(terminal.inputCommand)}
          disabled={!terminal.inputCommand.trim() || terminal.isExecuting}
          className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-m3-primary text-m3-on-primary text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Ejecutar</span>
        </button>
      </div>
    </div>
  );
}
