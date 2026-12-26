import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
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
 * Low-level IPC transport wrapper isolating @tauri-apps/api from UI and domain layers.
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

export function toTauriAssetUrl(filePath: string): string {
  return isTauri() ? convertFileSrc(filePath) : filePath;
}

export async function listenIpcEvent<TPayload = unknown>(
  eventName: string,
  handler: (payload: TPayload) => void,
): Promise<() => void> {
  if (!isTauri()) {
    return () => {};
  }
  return listen<TPayload>(eventName, (event) => handler(event.payload));
}

export const currentWindowControls = {
  async setLogicalSize(width: number, height: number): Promise<void> {
    if (!isTauri()) return;
    await getCurrentWebviewWindow().setSize(new LogicalSize(width, height));
  },
  async minimize(): Promise<void> {
    if (!isTauri()) return;
    await getCurrentWebviewWindow().minimize();
  },
  async close(): Promise<void> {
    if (!isTauri()) return;
    await getCurrentWebviewWindow().close();
  },
  async setAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
    if (!isTauri()) return;
    await getCurrentWebviewWindow().setAlwaysOnTop(alwaysOnTop);
  },
};
