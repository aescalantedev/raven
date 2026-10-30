import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
  WheelEvent as ReactWheelEvent,
} from "react";
import { useCallback, useRef } from "react";
import type { ScrcpySessionState } from "../../../services/ipc/contracts";
import { scrcpyIpcService } from "../../../services/ipc/scrcpyIpc.service";
import { mapKeyboardEventToKeycode } from "../utils/androidKeyMap";

interface UseScrcpyInputControlsOptions {
  sessionState: ScrcpySessionState;
}

export function useScrcpyInputControls({
  sessionState,
}: UseScrcpyInputControlsOptions) {
  const isPointerDownRef = useRef<boolean>(false);
  const lastMoveSentAtRef = useRef<number>(0);

  const sendPointerEvent = useCallback(
    (
      action: "down" | "up" | "move",
      e: ReactPointerEvent<HTMLCanvasElement>,
    ) => {
      if (sessionState !== "streaming") return;
      const canvas = e.currentTarget;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      void scrcpyIpcService.sendControl({
        type: "pointer",
        action,
        pointer_x: pointerX,
        pointer_y: pointerY,
        container_width: rect.width,
        container_height: rect.height,
        screen_width: canvas.width > 0 ? canvas.width : undefined,
        screen_height: canvas.height > 0 ? canvas.height : undefined,
        pressure: action === "up" ? 0.0 : e.pressure > 0 ? e.pressure : 1.0,
        buttons: action === "up" ? 0 : e.buttons || 1,
      });
    },
    [sessionState],
  );

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;
    sendPointerEvent("down", e);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current || sessionState !== "streaming") return;
    const now = performance.now();
    if (now - lastMoveSentAtRef.current < 12) {
      return;
    }
    lastMoveSentAtRef.current = now;
    sendPointerEvent("move", e);
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    sendPointerEvent("up", e);
  };

  const handleWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;
    const deltaX = Math.max(-1, Math.min(1, -e.deltaX / 120));
    const deltaY = Math.max(-1, Math.min(1, -e.deltaY / 120));

    void scrcpyIpcService.sendControl({
      type: "wheel",
      pointer_x: pointerX,
      pointer_y: pointerY,
      container_width: rect.width,
      container_height: rect.height,
      screen_width: canvas.width > 0 ? canvas.width : undefined,
      screen_height: canvas.height > 0 ? canvas.height : undefined,
      delta_x: deltaX,
      delta_y: deltaY,
    });
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;

    const mapped = mapKeyboardEventToKeycode(e.nativeEvent);
    if (mapped) {
      e.preventDefault();
      void scrcpyIpcService.sendControl({
        type: "keycode",
        action: "down",
        keycode: mapped.keycode,
        meta_state: mapped.metaState,
      });
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      void scrcpyIpcService.sendControl({
        type: "text",
        text: e.key,
      });
    }
  };

  const handleKeyUp = (e: ReactKeyboardEvent<HTMLCanvasElement>) => {
    if (sessionState !== "streaming") return;
    const mapped = mapKeyboardEventToKeycode(e.nativeEvent);
    if (mapped) {
      e.preventDefault();
      void scrcpyIpcService.sendControl({
        type: "keycode",
        action: "up",
        keycode: mapped.keycode,
        meta_state: mapped.metaState,
      });
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (sessionState === "streaming") {
      void scrcpyIpcService.sendControl({ type: "back_or_screen_on" });
    }
  };

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUpOrCancel,
    handleWheel,
    handleKeyDown,
    handleKeyUp,
    handleContextMenu,
  };
}
