import { AlertTriangle, Loader2, Power } from "lucide-react";
import type { DeviceRebootMode } from "../../../services/ipc/contracts";

interface RebootConfirmationModalProps {
  mode: DeviceRebootMode;
  isRebooting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Modal dialog for confirming device reboot operations (normal, bootloader, recovery).
 */
export function RebootConfirmationModal({
  mode,
  isRebooting,
  onCancel,
  onConfirm,
}: RebootConfirmationModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-raven-panel border border-raven-border rounded-xl p-5 shadow-2xl flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-raven-warning/15 border border-raven-warning/30 flex items-center justify-center text-raven-warning shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-raven-text">
              Confirmar reinicio del dispositivo
            </h3>
            <p className="text-xs text-raven-muted">
              Modo: <span className="font-mono text-raven-accent uppercase">{mode}</span>
            </p>
          </div>
        </div>

        <p className="text-xs text-raven-text/80 leading-relaxed">
          El dispositivo se desconectará temporalmente de ADB y la sesión de pantalla se cerrará durante el reinicio. ¿Deseas proceder?
        </p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-raven-border">
          <button
            type="button"
            onClick={onCancel}
            disabled={isRebooting}
            className="px-3.5 py-1.5 rounded-lg border border-raven-border bg-raven-elevated text-xs font-medium text-raven-text hover:bg-raven-border transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isRebooting}
            className="px-4 py-1.5 rounded-lg bg-raven-warning/20 border border-raven-warning/40 text-xs font-semibold text-raven-warning hover:bg-raven-warning/30 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isRebooting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Reiniciando...</span>
              </>
            ) : (
              <>
                <Power className="w-3.5 h-3.5" />
                <span>Reiniciar ahora</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
