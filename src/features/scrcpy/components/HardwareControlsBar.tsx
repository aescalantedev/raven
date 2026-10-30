import {
  ArrowLeft,
  Camera,
  ChevronDown,
  ChevronUp,
  Home,
  Loader2,
  Menu,
  Power,
  Volume1,
  Volume2,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  HardwareControlActionId,
  HardwareControlButton,
} from "../models/scrcpy.model";

interface HardwareControlsBarProps {
  buttons: HardwareControlButton[];
  activeButton: HardwareControlActionId | null;
  isCollapsed: boolean;
  canUseControls: boolean;
  isTakingScreenshot: boolean;
  screenshotSuccess: boolean;
  onButtonClick: (id: HardwareControlActionId) => void;
  onScreenshotClick: () => void;
  onToggleCollapse: () => void;
}

function renderHardwareIcon(id: HardwareControlActionId): ReactNode {
  switch (id) {
    case "volume-up":
      return <Volume2 className="w-3.5 h-3.5" />;
    case "volume-down":
      return <Volume1 className="w-3.5 h-3.5" />;
    case "power":
      return <Power className="w-3.5 h-3.5" />;
    case "home":
      return <Home className="w-3.5 h-3.5" />;
    case "back":
      return <ArrowLeft className="w-3.5 h-3.5" />;
    case "menu":
      return <Menu className="w-3.5 h-3.5" />;
  }
}

/**
 * Vertical strip of hardware control buttons (volume, power, navigation, screenshot).
 */
export function HardwareControlsBar({
  buttons,
  activeButton,
  isCollapsed,
  canUseControls,
  isTakingScreenshot,
  screenshotSuccess,
  onButtonClick,
  onScreenshotClick,
  onToggleCollapse,
}: HardwareControlsBarProps) {
  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0 self-center">
      {!isCollapsed &&
        buttons.map((btn) => {
          const isPressed = activeButton === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onButtonClick(btn.id)}
              disabled={!canUseControls}
              title={`${btn.label} (ADB Keyevent)`}
              className={`w-[68px] py-2 px-1.5 rounded-lg border flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer active:scale-95 disabled:opacity-40 disabled:pointer-events-none ${
                isPressed
                  ? "bg-raven-accent/25 border-raven-accent text-raven-accent scale-95"
                  : "bg-raven-elevated/90 hover:bg-raven-elevated border-raven-border hover:border-raven-accent/50"
              }`}
            >
              <span
                className={`transition-colors ${
                  isPressed
                    ? "text-raven-accent"
                    : "text-raven-text/90 group-hover:text-raven-accent"
                }`}
              >
                {renderHardwareIcon(btn.id)}
              </span>
              <span
                className={`text-[10px] font-medium leading-none transition-colors ${
                  isPressed
                    ? "text-raven-text"
                    : "text-raven-muted group-hover:text-raven-text"
                }`}
              >
                {btn.label}
              </span>
            </button>
          );
        })}

      {!isCollapsed && (
        <button
          type="button"
          onClick={onScreenshotClick}
          disabled={!canUseControls || isTakingScreenshot}
          title="Capturar pantalla actual en alta resolución"
          className={`w-[68px] py-2 px-1.5 rounded-lg border flex flex-col items-center justify-center gap-1 transition-all group cursor-pointer active:scale-95 disabled:opacity-40 disabled:pointer-events-none ${
            screenshotSuccess
              ? "bg-raven-success/20 border-raven-success text-raven-success"
              : "bg-raven-elevated/90 hover:bg-raven-elevated border-raven-border hover:border-raven-accent/50"
          }`}
        >
          {isTakingScreenshot ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-raven-accent" />
          ) : (
            <Camera className="w-3.5 h-3.5 text-raven-text/90 group-hover:text-raven-accent" />
          )}
          <span className="text-[10px] font-medium leading-none text-raven-muted group-hover:text-raven-text">
            {screenshotSuccess ? "Guardada" : "Captura"}
          </span>
        </button>
      )}

      <button
        type="button"
        onClick={onToggleCollapse}
        title={
          isCollapsed
            ? "Mostrar controles físicos"
            : "Contraer controles físicos"
        }
        className="w-[68px] py-1.5 rounded-lg bg-raven-elevated/60 hover:bg-raven-elevated border border-raven-border hover:border-raven-accent/40 flex items-center justify-center text-raven-muted hover:text-raven-text transition-colors mt-0.5 cursor-pointer"
      >
        {isCollapsed ? (
          <ChevronDown className="w-3.5 h-3.5" />
        ) : (
          <ChevronUp className="w-3.5 h-3.5" />
        )}
      </button>
    </div>
  );
}
