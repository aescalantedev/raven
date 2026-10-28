import { invoke, isTauri } from "@tauri-apps/api/core";
import type {
  AdbErrorCode,
  AdbServiceError,
  IpcResult,
  RegisteredIpcCommand,
} from "./contracts";

function isAdbServiceError(value: unknown): value is AdbServiceError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return typeof candidate.code === "string" && typeof candidate.message === "string";
}

/**
 * Low-level IPC transport wrapper isolating @tauri-apps/api/core from UI and domain layers.
 */
export async function invokeIpcCommand<TResponse>(
  command: RegisteredIpcCommand,
  args?: Record<string, unknown>,
): Promise<IpcResult<TResponse>> {
  if (!isTauri()) {
    return {
      ok: false,
      error: {
        command,
        code: "ipc_unavailable",
        message: "El entorno nativo de Tauri no está activo en esta sesión.",
      },
    };
  }

  try {
    const data = await invoke<TResponse>(command, args);
    return { ok: true, data };
  } catch (err) {
    if (isAdbServiceError(err)) {
      return {
        ok: false,
        error: {
          command,
          code: err.code as AdbErrorCode,
          message: err.message,
          details: err.details ?? null,
        },
      };
    }

    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: {
        command,
        code: "unexpected_error",
        message,
        details: null,
      },
    };
  }
}
