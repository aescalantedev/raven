import type { IpcResult, TerminalExecutionResult } from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const terminalIpcService = {
  async executeCommand(
    command: string,
    serial?: string,
    unrestricted = false,
  ): Promise<IpcResult<TerminalExecutionResult>> {
    return invokeIpcCommand<TerminalExecutionResult>("execute_terminal_command", {
      command,
      serial,
      unrestricted,
    });
  },
};
