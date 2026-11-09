import {
  ChevronDown,
  Disc3,
  FastForward,
  Headphones,
  Pause,
  Play,
  Repeat,
  Rewind,
  Shuffle,
} from "lucide-react";
import { useState } from "react";

export function MediaPlaybackWidget() {
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [progress] = useState<number>(65);

  return (
    <div className="relative h-full w-full rounded-2xl bg-gradient-to-br from-raven-surface via-raven-surface/85 to-raven-elevated/70 border border-raven-border p-4 shadow-sm hover:border-raven-accent/30 transition-all flex flex-col justify-between overflow-hidden">
      {/* Background ambient glow using theme accent */}
      <div
        className="absolute -top-12 -right-12 w-36 h-36 rounded-full blur-2xl opacity-15 pointer-events-none"
        style={{
          background: "radial-gradient(circle, var(--color-raven-accent) 0%, transparent 70%)",
        }}
      />

      {/* Top Header: Source & Output Device Selector */}
      <div className="flex items-center justify-between text-[11px] mb-1">
        <div className="flex items-center gap-1.5 font-medium text-raven-success">
          <span className="w-2 h-2 rounded-full bg-raven-success animate-pulse" />
          <span>Spotify Connect</span>
        </div>

        <button
          type="button"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-raven-elevated hover:bg-raven-surface border border-raven-border text-[10.5px] text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
        >
          <Headphones className="w-3 h-3 text-raven-accent" />
          <span>Reproducir en PC</span>
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>
      </div>

      {/* Center: Track Art & Meta */}
      <div className="flex items-center gap-3.5 my-auto">
        {/* Album Artwork thumbnail */}
        <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-raven-elevated to-raven-surface border border-raven-border flex items-center justify-center shrink-0 shadow-md overflow-hidden group">
          <Disc3
            className={`w-7 h-7 text-raven-accent ${
              isPlaying ? "animate-spin [animation-duration:6s]" : ""
            }`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 className="text-[13.5px] font-bold text-raven-text truncate leading-tight">
              Intro (Infected World)
            </h4>
          </div>
          <p className="text-[11px] text-raven-muted truncate mt-0.5">
            Sickick • Trap Symphony Remix
          </p>
          <div className="mt-1">
            <span className="px-2 py-0.5 rounded bg-raven-success/15 border border-raven-success/25 text-[9px] font-semibold text-raven-success tracking-wider">
              Hi-Res Lossless 24-bit
            </span>
          </div>
        </div>
      </div>

      {/* Bottom: Progress Bar & Transport Controls */}
      <div className="mt-2 flex flex-col gap-1.5">
        {/* Progress bar */}
        <div className="relative w-full h-1.5 bg-raven-elevated rounded-full overflow-hidden cursor-pointer group">
          <div
            className="h-full bg-gradient-to-r from-raven-accent to-raven-gold rounded-full relative"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Timestamps */}
        <div className="flex items-center justify-between text-[10px] text-raven-muted font-mono leading-none">
          <span>2:18</span>
          <span>-1:18</span>
        </div>

        {/* Media Buttons */}
        <div className="flex items-center justify-between px-3 pt-0.5">
          <button
            type="button"
            className="text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
            title="Aleatorio"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className="text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
            title="Anterior"
          >
            <Rewind className="w-4 h-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            className="w-8 h-8 rounded-full bg-raven-text text-raven-bg flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-md cursor-pointer"
            title={isPlaying ? "Pausar" : "Reproducir"}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            className="text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
            title="Siguiente"
          >
            <FastForward className="w-4 h-4 fill-current" />
          </button>
          <button
            type="button"
            className="text-raven-muted hover:text-raven-text transition-colors cursor-pointer"
            title="Repetir"
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
