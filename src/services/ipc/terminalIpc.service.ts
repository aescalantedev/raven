import type { IpcResult, TerminalExecutionResult } from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const terminalIpcService = {
  async executeCommand(
    command: string,
    serial?: string
  ): Promise<IpcResult<TerminalExecutionResult>> {
    return invokeIpcCommand<TerminalExecutionResult>("execute_terminal_command", {
      command,
      serial,
    });
  },
};
