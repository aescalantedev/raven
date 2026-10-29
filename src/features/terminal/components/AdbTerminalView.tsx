import { useState, useRef, useEffect } from "react";
import {
  Terminal,
  Play,
  Trash2,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Sparkles,
  Smartphone,
  ShieldAlert,
} from "lucide-react";
import { terminalIpcService } from "../../../services/ipc/terminalIpc.service";
import type { TerminalExecutionResult } from "../../../services/ipc/contracts";

interface AdbTerminalViewProps {
  selectedSerial: string | null;
  deviceLabel: string | null;
  isDeviceAuthorized: boolean;
}

interface TerminalHistoryItem {
  id: string;
  command: string;
  result?: TerminalExecutionResult;
  error?: string;
  timestamp: string;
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

export function AdbTerminalView({
  selectedSerial,
  deviceLabel,
  isDeviceAuthorized,
}: AdbTerminalViewProps) {
  const [inputCommand, setInputCommand] = useState("");
  const [history, setHistory] = useState<TerminalHistoryItem[]>([]);
  const [commandLog, setCommandLog] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isExecuting, setIsExecuting] = useState(false);
  const [copied, setCopied] = useState(false);

  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Auto-scroll on new entries
  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleRunCommand = async (cmdToRun: string) => {
    const trimmed = cmdToRun.trim();
    if (!trimmed || isExecuting) return;

    if (trimmed.toLowerCase() === "clear") {
      setHistory([]);
      setInputCommand("");
      return;
    }

    // Save to local recall history
    setCommandLog((prev) => [...prev, trimmed]);
    setHistoryIndex(-1);
    setInputCommand("");
    setIsExecuting(true);

    const now = new Date();
    const timeStr = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    const item: TerminalHistoryItem = {
      id: `${Date.now()}-${Math.random()}`,
      command: trimmed,
      timestamp: timeStr,
    };

    try {
      const res = await terminalIpcService.executeCommand(
        trimmed,
        selectedSerial ?? undefined
      );

      if (res.ok) {
        if (trimmed.toLowerCase() === "clear") {
          setHistory([]);
        } else {
          item.result = res.data;
          setHistory((prev) => [...prev, item]);
        }
      } else {
        item.error = res.error.message || "Error al ejecutar el comando";
        setHistory((prev) => [...prev, item]);
      }
    } catch (err: unknown) {
      item.error =
        err instanceof Error ? err.message : "Error inesperado de comunicación";
      setHistory((prev) => [...prev, item]);
    } finally {
      setIsExecuting(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleRunCommand(inputCommand);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (commandLog.length === 0) return;
      const nextIndex =
        historyIndex === -1 ? commandLog.length - 1 : Math.max(0, historyIndex - 1);
      setHistoryIndex(nextIndex);
      setInputCommand(commandLog[nextIndex]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex === -1) return;
      const nextIndex = historyIndex + 1;
      if (nextIndex >= commandLog.length) {
        setHistoryIndex(-1);
        setInputCommand("");
      } else {
        setHistoryIndex(nextIndex);
        setInputCommand(commandLog[nextIndex]);
      }
    }
  };

  const handleCopyAll = () => {
    if (history.length === 0) return;
    const text = history
      .map((item) => {
        const out = item.result?.stdout ? `\n${item.result.stdout}` : "";
        const err = item.result?.stderr ? `\nSTDERR: ${item.result.stderr}` : "";
        const fail = item.error ? `\nERROR: ${item.error}` : "";
        return `$ ${item.command}${out}${err}${fail}`;
      })
      .join("\n\n");

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClear = () => {
    setHistory([]);
    inputRef.current?.focus();
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#0A0A0D] p-6 overflow-hidden">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-4 border-b border-[#292932]">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[#20202A] text-[#9B83F5]">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-[#EAEAF0]">
                Terminal ADB Controlada
              </h1>
              <span className="text-xs px-2 py-0.5 rounded bg-[#20202A] text-[#9B83F5] font-mono">
                sandboxed
              </span>
            </div>
            <p className="text-xs text-[#A0A0B3]">
              Ejecución segura de comandos de diagnóstico e inspección directa.
            </p>
          </div>
        </div>

        {/* Target device status & actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#17171E] border border-[#292932] text-xs">
            <Smartphone className="w-4 h-4 text-[#A0A0B3]" />
            <span className="text-[#A0A0B3]">Dispositivo:</span>
            <span className="font-medium text-[#EAEAF0]">
              {deviceLabel || selectedSerial || "Ninguno"}
            </span>
            {isDeviceAuthorized ? (
              <span className="w-2 h-2 rounded-full bg-[#4ADE80]" title="Autorizado" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-[#F87171]" title="No autorizado" />
            )}
          </div>

          <button
            onClick={handleCopyAll}
            disabled={history.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17171E] hover:bg-[#20202A] border border-[#292932] text-xs text-[#EAEAF0] disabled:opacity-40 transition-colors"
            title="Copiar historial de salida"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#A0A0B3]" />
                <span>Copiar</span>
              </>
            )}
          </button>

          <button
            onClick={handleClear}
            disabled={history.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17171E] hover:bg-[#20202A] border border-[#292932] text-xs text-[#EAEAF0] disabled:opacity-40 transition-colors"
            title="Limpiar consola"
          >
            <Trash2 className="w-3.5 h-3.5 text-[#A0A0B3]" />
            <span>Limpiar</span>
          </button>
        </div>
      </div>

      {/* Quick commands bar */}
      <div className="flex items-center gap-2 py-3 overflow-x-auto text-xs no-scrollbar">
        <span className="text-[#A0A0B3] flex items-center gap-1 text-[11px] uppercase tracking-wider shrink-0 font-medium">
          <Sparkles className="w-3 h-3 text-[#9B83F5]" />
          Atajos:
        </span>
        {QUICK_COMMANDS.map((item) => (
          <button
            key={item.cmd}
            onClick={() => handleRunCommand(item.cmd)}
            disabled={isExecuting}
            className="px-2.5 py-1 rounded bg-[#17171E] hover:bg-[#20202A] border border-[#292932] text-[#EAEAF0] hover:text-[#9B83F5] text-xs font-mono transition-colors shrink-0 disabled:opacity-50"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Terminal Viewport */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="flex-1 min-h-0 bg-[#121217] rounded-xl border border-[#292932] p-4 font-mono text-xs overflow-y-auto flex flex-col gap-3 shadow-inner cursor-text"
      >
        {history.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center text-center p-8">
            <Terminal className="w-10 h-10 text-[#292932] mb-3" />
            <h3 className="text-sm font-medium text-[#EAEAF0] mb-1">
              Consola ADB Lista
            </h3>
            <p className="text-xs text-[#A0A0B3] max-w-md mb-4">
              Ingresa comandos de diagnóstico o utiliza los atajos superiores.
              Los comandos están sujetos a una lista estricta de seguridad.
            </p>
            <div className="bg-[#17171E] border border-[#292932] rounded-lg p-3 text-left max-w-sm text-[11px] text-[#A0A0B3] space-y-1">
              <div>
                <span className="text-[#9B83F5]">adb devices -l</span> - Lista dispositivos
              </div>
              <div>
                <span className="text-[#9B83F5]">adb shell dumpsys battery</span> - Estado de batería
              </div>
              <div>
                <span className="text-[#9B83F5]">adb shell df -h /data</span> - Espacio en disco
              </div>
              <div>
                <span className="text-[#9B83F5]">adb shell wm size</span> - Resolución nativa
              </div>
              <div>
                <span className="text-[#9B83F5]">help</span> - Ver comandos permitidos
              </div>
            </div>
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="flex flex-col gap-1 pb-3 border-b border-[#20202A]/60">
              {/* Command Prompt Line */}
              <div className="flex items-center justify-between text-[11px] text-[#A0A0B3]">
                <div className="flex items-center gap-2">
                  <span className="text-[#9B83F5] font-semibold">$</span>
                  <span className="text-[#EAEAF0] font-medium">{item.command}</span>
                </div>
                <div className="flex items-center gap-3 text-[10px]">
                  {item.result?.durationMs !== undefined && (
                    <span className="flex items-center gap-1 text-[#A0A0B3]">
                      <Clock className="w-3 h-3" />
                      {item.result.durationMs}ms
                    </span>
                  )}
                  {item.result?.exitCode !== undefined && item.result?.exitCode !== null && (
                    <span
                      className={`px-1.5 py-0.2 rounded font-mono ${
                        item.result.exitCode === 0
                          ? "bg-[#4ADE80]/10 text-[#4ADE80]"
                          : "bg-[#F87171]/10 text-[#F87171]"
                      }`}
                    >
                      exit {item.result.exitCode}
                    </span>
                  )}
                  <span className="text-[#71717A]">{item.timestamp}</span>
                </div>
              </div>

              {/* Warnings if any */}
              {item.result?.warning && (
                <div className="flex items-center gap-1.5 text-xs text-[#F5AE60] bg-[#F5AE60]/10 p-2 rounded border border-[#F5AE60]/20">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.result.warning}</span>
                </div>
              )}

              {/* Stdout output */}
              {item.result?.stdout && (
                <pre className="whitespace-pre-wrap text-[#D4D4D8] leading-relaxed select-text overflow-x-auto">
                  {item.result.stdout}
                </pre>
              )}

              {/* Stderr output */}
              {item.result?.stderr && (
                <pre className="whitespace-pre-wrap text-[#F87171] leading-relaxed select-text overflow-x-auto bg-[#F87171]/5 p-2 rounded border border-[#F87171]/10">
                  {item.result.stderr}
                </pre>
              )}

              {/* Error boundary */}
              {item.error && (
                <div className="flex items-center gap-2 text-xs text-[#F87171] bg-[#F87171]/10 p-2 rounded border border-[#F87171]/20">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{item.error}</span>
                </div>
              )}
            </div>
          ))
        )}

        {isExecuting && (
          <div className="flex items-center gap-2 text-[#9B83F5] text-xs py-2">
            <span className="w-2 h-2 rounded-full bg-[#9B83F5] animate-ping" />
            <span>Ejecutando en el dispositivo...</span>
          </div>
        )}

        <div ref={terminalEndRef} />
      </div>

      {/* Command Input Box */}
      <div className="mt-3 flex items-center gap-2 bg-[#17171E] border border-[#292932] rounded-xl px-4 py-2.5 focus-within:border-[#9B83F5] transition-colors">
        <span className="text-[#9B83F5] font-mono font-semibold text-sm select-none">
          adb &gt;
        </span>
        <input
          ref={inputRef}
          type="text"
          value={inputCommand}
          onChange={(e) => setInputCommand(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isExecuting}
          placeholder="Escribe un comando (ej: shell dumpsys battery, help, clear)..."
          className="flex-1 bg-transparent border-none outline-none font-mono text-xs text-[#EAEAF0] placeholder-[#71717A]"
        />
        <button
          onClick={() => handleRunCommand(inputCommand)}
          disabled={!inputCommand.trim() || isExecuting}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9B83F5] hover:bg-[#8B72E8] text-white text-xs font-medium disabled:opacity-40 transition-colors"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Ejecutar</span>
        </button>
      </div>
    </div>
  );
}
