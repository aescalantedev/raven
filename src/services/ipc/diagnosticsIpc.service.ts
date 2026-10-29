import type { IpcResult, SystemDiagnosticsSnapshot } from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const diagnosticsIpcService = {
  async getDeviceDiagnostics(
    serial?: string | null,
  ): Promise<IpcResult<SystemDiagnosticsSnapshot>> {
    return invokeIpcCommand<SystemDiagnosticsSnapshot>(
      "get_device_diagnostics",
      {
        serial: serial ?? null,
      },
    );
  },
};
