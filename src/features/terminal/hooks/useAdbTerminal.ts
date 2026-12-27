import { useCallback, useEffect, useRef, useState } from "react";
import type { TerminalExecutionResult } from "../../../services/ipc/contracts";
import { terminalIpcService } from "../../../services/ipc/terminalIpc.service";

export interface TerminalHistoryItem {
  id: string;
  command: string;
  result?: TerminalExecutionResult;
  error?: string;
  timestamp: string;
}

export function useAdbTerminal(selectedSerial: string | null) {
  const [inputCommand, setInputCommand] = useState("");
  const [history, setHistory] = useState<TerminalHistoryItem[]>([]);
  const [commandLog, setCommandLog] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isExecuting, setIsExecuting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [unrestrictedMode, setUnrestrictedMode] = useState(false);

  const terminalEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleRunCommand = useCallback(
    async (cmdToRun: string) => {
      const trimmed = cmdToRun.trim();
      if (!trimmed || isExecuting) return;

      if (trimmed.toLowerCase() === "clear") {
        setHistory([]);
        setInputCommand("");
        return;
      }

      setCommandLog((prev) => [...prev, trimmed]);
      setHistoryIndex(-1);
      setInputCommand("");
      setIsExecuting(true);

      const timeStr = new Date().toLocaleTimeString([], {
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
        const result = await terminalIpcService.executeCommand(
          trimmed,
          selectedSerial ?? undefined,
          unrestrictedMode,
        );

        if (result.ok) {
          item.result = result.data;
          setHistory((prev) => [...prev, item]);
        } else {
          item.error = result.error.message || "Error al ejecutar el comando";
          setHistory((prev) => [...prev, item]);
        }
      } catch (err: unknown) {
        item.error =
          err instanceof Error
            ? err.message
            : "Error inesperado de comunicación";
        setHistory((prev) => [...prev, item]);
      } finally {
        setIsExecuting(false);
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    },
    [isExecuting, selectedSerial, unrestrictedMode],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void handleRunCommand(inputCommand);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (commandLog.length === 0) return;
        const nextIndex =
          historyIndex === -1
            ? commandLog.length - 1
            : Math.max(0, historyIndex - 1);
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
    },
    [commandLog, handleRunCommand, historyIndex, inputCommand],
  );

  const handleCopyAll = useCallback(() => {
    if (history.length === 0) return;
    const text = history
      .map((item) => {
        const out = item.result?.stdout ? `\n${item.result.stdout}` : "";
        const err = item.result?.stderr
          ? `\nSTDERR: ${item.result.stderr}`
          : "";
        const fail = item.error ? `\nERROR: ${item.error}` : "";
        return `$ ${item.command}${out}${err}${fail}`;
      })
      .join("\n\n");

    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [history]);

  const handleClear = useCallback(() => {
    setHistory([]);
    inputRef.current?.focus();
  }, []);

  return {
    inputCommand,
    setInputCommand,
    history,
    isExecuting,
    copied,
    unrestrictedMode,
    setUnrestrictedMode,
    terminalEndRef,
    inputRef,
    handleRunCommand,
    handleKeyDown,
    handleCopyAll,
    handleClear,
  };
}
