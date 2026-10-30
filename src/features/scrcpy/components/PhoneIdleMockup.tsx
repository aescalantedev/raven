import {
  Camera,
  Folder,
  Image as ImageIcon,
  MessageSquare,
  Music,
  Paintbrush,
  Phone,
  Play,
  Search,
  Shield,
  Wifi,
} from "lucide-react";
import phoneWallpaper from "../../../assets/phone-wallpaper.png";
import { BrandAppIcon } from "../../../core/components/BrandAppIcon";
import type { ScreenMirrorConfig } from "../models/scrcpy.model";

interface PhoneIdleMockupProps {
  initialConfig: ScreenMirrorConfig;
  selectedSerial: string | null;
  isDeviceAuthorized: boolean;
  onStartStreaming: () => void;
}

/**
 * Static preview of an Android smartphone home screen when mirror streaming is idle.
 */
export function PhoneIdleMockup({
  initialConfig,
  selectedSerial,
  isDeviceAuthorized,
  onStartStreaming,
}: PhoneIdleMockupProps) {
  return (
    <>
      <div className="absolute inset-0 bg-gradient-to-b from-[#0B0E23] via-[#131836] to-[#06070D]" />
      <img
        src={phoneWallpaper}
        alt=""
        aria-hidden="true"
        className="absolute inset-x-0 top-[14%] w-full h-[52%] object-cover opacity-90 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/90 pointer-events-none" />

      {/* Android status bar */}
      <div className="relative z-10 flex items-center justify-between px-3.5 pt-2 text-[9.5px] font-medium text-white/90">
        <span>{initialConfig.clockTime}</span>
        <span className="w-2 h-2 rounded-full bg-black ring-1 ring-white/15" />
        <div className="flex items-center gap-1">
          <Wifi className="w-2.5 h-2.5" />
          <div className="w-3.5 h-2 rounded-[2px] border border-white/75 p-[1px] flex items-center">
            <div className="h-full w-3/4 bg-white rounded-[1px]" />
          </div>
        </div>
      </div>

      {/* Clock + Weather widget */}
      <div className="relative z-10 px-4 pt-3 flex items-start justify-between">
        <div>
          <div className="text-[32px] font-light tracking-tight text-white leading-none">
            {initialConfig.clockTime}
          </div>
          <div className="text-[10px] text-white/80 mt-1">
            {initialConfig.dateLabel}
          </div>
        </div>

        <div className="flex flex-col items-end pt-1">
          <div className="relative w-8 h-6 flex items-center justify-end">
            <span className="w-4 h-4 rounded-full bg-[#F5AE60] shadow-[0_0_10px_rgba(245,174,96,0.7)]" />
            <span className="absolute left-0.5 bottom-0.5 w-4 h-2.5 rounded-full bg-white/90" />
          </div>
          <span className="text-[8.5px] text-white/75 mt-0.5">
            {initialConfig.weatherLabel}
          </span>
        </div>
      </div>

      {/* Interactive quick-start pill in center of phone when device is ready */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-3">
        {selectedSerial && isDeviceAuthorized ? (
          <button
            type="button"
            onClick={onStartStreaming}
            className="px-3.5 py-2 rounded-xl bg-raven-base/80 hover:bg-raven-accent border border-raven-accent/60 text-white text-[11px] font-semibold flex items-center gap-2 shadow-lg backdrop-blur-md transition-all cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Iniciar control en vivo</span>
          </button>
        ) : null}
      </div>

      {/* Home screen launcher icons */}
      <div className="relative z-10 px-3 pb-2 space-y-3">
        <div className="grid grid-cols-4 gap-x-2 gap-y-2.5 text-center">
          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#7EA6FF] to-[#8C68F6] flex items-center justify-center shadow-md">
              <ImageIcon className="w-4 h-4 text-white" />
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Galería
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <BrandAppIcon
              brand="playstore"
              className="w-9 h-9 rounded-xl shadow-md"
            />
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Play Store
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-md">
              <Folder className="w-4 h-4 text-[#F5AE60] fill-[#F5AE60]" />
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Gestor de...
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF5B79] to-[#FF8C66] flex items-center justify-center shadow-md">
              <Music className="w-4 h-4 text-white" />
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Música
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shadow-md">
              <Search className="w-4 h-4 text-[#4285F4]" />
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Buscar
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#10B981] to-[#047857] flex items-center justify-center shadow-md">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Seguridad
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#6D28D9] flex items-center justify-center shadow-md">
              <Paintbrush className="w-4 h-4 text-white" />
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Temas
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#D97706] flex items-center justify-center shadow-md">
              <span className="text-[10px] font-bold text-white tracking-wider">
                LIM
              </span>
            </div>
            <span className="text-[8.5px] text-white/90 truncate w-full">
              Limpiador
            </span>
          </div>
        </div>

        {/* Carousel indicators */}
        <div className="flex items-center justify-center gap-1 py-0.5">
          <span className="w-1 h-1 rounded-full bg-white/40" />
          <span className="w-1 h-1 rounded-full bg-white" />
          <span className="w-1 h-1 rounded-full bg-white/40" />
        </div>

        {/* Bottom dock */}
        <div className="pt-1 border-t border-white/10 grid grid-cols-4 gap-2">
          <div className="flex justify-center">
            <div className="w-10 h-10 rounded-2xl bg-[#22C55E] flex items-center justify-center shadow-md">
              <Phone className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="flex justify-center">
            <div className="w-10 h-10 rounded-2xl bg-[#3B82F6] flex items-center justify-center shadow-md">
              <MessageSquare className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="flex justify-center">
            <BrandAppIcon brand="chrome" className="w-10 h-10 rounded-2xl shadow-md" />
          </div>
          <div className="flex justify-center">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#4B5563] to-[#1F2937] flex items-center justify-center shadow-md">
              <Camera className="w-5 h-5 text-white" />
            </div>
          </div>
        </div>

        {/* Android bottom home pill gesture bar */}
        <div className="flex justify-center pt-1 pb-0.5">
          <div className="w-20 h-1 rounded-full bg-white/70" />
        </div>
      </div>
    </>
  );
}
