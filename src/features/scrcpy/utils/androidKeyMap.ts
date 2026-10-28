import type { HardwareControlActionId } from "../models/scrcpy.model";

export const ANDROID_KEYCODES = {
  HOME: 3,
  BACK: 4,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  POWER: 26,
  A: 29,
  C: 31,
  V: 50,
  X: 52,
  Z: 54,
  TAB: 61,
  SPACE: 62,
  ENTER: 66,
  DEL: 67,
  PAGE_UP: 92,
  PAGE_DOWN: 93,
  ESCAPE: 111,
  FORWARD_DEL: 112,
  MOVE_HOME: 122,
  MOVE_END: 123,
  APP_SWITCH: 187,
} as const;

export const ANDROID_META_CTRL_ON = 0x1000;
export const ANDROID_META_SHIFT_ON = 0x0001;
export const ANDROID_META_ALT_ON = 0x0002;

/**
 * Maps Raven's right-hand hardware control buttons to Android KeyEvent codes.
 */
export function mapHardwareButtonToKeycode(id: HardwareControlActionId): number {
  switch (id) {
    case "volume-up":
      return ANDROID_KEYCODES.VOLUME_UP;
    case "volume-down":
      return ANDROID_KEYCODES.VOLUME_DOWN;
    case "power":
      return ANDROID_KEYCODES.POWER;
    case "home":
      return ANDROID_KEYCODES.HOME;
    case "back":
      return ANDROID_KEYCODES.BACK;
    case "menu":
      return ANDROID_KEYCODES.APP_SWITCH;
  }
}

/**
 * Maps non-printable browser KeyboardEvent keys to Android KeyEvent codes.
 * Printable characters are sent via `TYPE_INJECT_TEXT` for layout-independent accuracy.
 */
export function mapKeyboardEventToKeycode(e: KeyboardEvent): {
  keycode: number;
  metaState: number;
} | null {
  let metaState = 0;
  if (e.ctrlKey || e.metaKey) metaState |= ANDROID_META_CTRL_ON;
  if (e.shiftKey) metaState |= ANDROID_META_SHIFT_ON;
  if (e.altKey) metaState |= ANDROID_META_ALT_ON;

  if (e.ctrlKey || e.metaKey) {
    switch (e.key.toLowerCase()) {
      case "a":
        return { keycode: ANDROID_KEYCODES.A, metaState };
      case "c":
        return { keycode: ANDROID_KEYCODES.C, metaState };
      case "v":
        return { keycode: ANDROID_KEYCODES.V, metaState };
      case "x":
        return { keycode: ANDROID_KEYCODES.X, metaState };
      case "z":
        return { keycode: ANDROID_KEYCODES.Z, metaState };
    }
  }

  switch (e.key) {
    case "Enter":
      return { keycode: ANDROID_KEYCODES.ENTER, metaState };
    case "Backspace":
      return { keycode: ANDROID_KEYCODES.DEL, metaState };
    case "Delete":
      return { keycode: ANDROID_KEYCODES.FORWARD_DEL, metaState };
    case "Tab":
      return { keycode: ANDROID_KEYCODES.TAB, metaState };
    case "Escape":
      return { keycode: ANDROID_KEYCODES.ESCAPE, metaState };
    case "ArrowUp":
      return { keycode: ANDROID_KEYCODES.DPAD_UP, metaState };
    case "ArrowDown":
      return { keycode: ANDROID_KEYCODES.DPAD_DOWN, metaState };
    case "ArrowLeft":
      return { keycode: ANDROID_KEYCODES.DPAD_LEFT, metaState };
    case "ArrowRight":
      return { keycode: ANDROID_KEYCODES.DPAD_RIGHT, metaState };
    case "PageUp":
      return { keycode: ANDROID_KEYCODES.PAGE_UP, metaState };
    case "PageDown":
      return { keycode: ANDROID_KEYCODES.PAGE_DOWN, metaState };
    case "Home":
      return { keycode: ANDROID_KEYCODES.MOVE_HOME, metaState };
    case "End":
      return { keycode: ANDROID_KEYCODES.MOVE_END, metaState };
    default:
      return null;
  }
}
