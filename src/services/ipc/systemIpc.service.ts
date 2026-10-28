import type { BackendHealthStatus, IpcResult } from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

/**
 * Service providing system-level IPC diagnostics with the Rust backend.
 */
export const systemIpcService = {
  async getBackendHealth(): Promise<IpcResult<BackendHealthStatus>> {
    return invokeIpcCommand<BackendHealthStatus>("get_backend_health");
  },
};
