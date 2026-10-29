import type { ActivityLogEntry, IpcResult } from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

export const activityIpcService = {
  async getRecentLogs(limit = 40): Promise<IpcResult<ActivityLogEntry[]>> {
    return invokeIpcCommand<ActivityLogEntry[]>("get_recent_activity_logs", {
      limit,
    });
  },

  async clearLogs(): Promise<IpcResult<boolean>> {
    return invokeIpcCommand<boolean>("clear_activity_logs");
  },

  async exportLogs(format: "json" | "txt" = "json"): Promise<IpcResult<string>> {
    return invokeIpcCommand<string>("export_activity_logs", { format });
  },
};
