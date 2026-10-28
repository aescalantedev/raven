import type { BrandIconKey } from "../../features/apps/models/app.model";

interface BrandAppIconProps {
  brand: BrandIconKey;
  className?: string;
}

/**
 * Pure SVG vector icons for Android applications displayed in the dashboard and package manager.
 */
export function BrandAppIcon({ brand, className = "w-8 h-8" }: BrandAppIconProps) {
  switch (brand) {
    case "whatsapp":
      return (
        <div
          className={`${className} rounded-lg bg-[#25D366] flex items-center justify-center shrink-0 shadow-inner`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.97-.31-1.66-.61-2.92-1.26-4.83-4.21-4.97-4.4-.15-.2-1.19-1.58-1.19-3.01 0-1.43.75-2.14 1.01-2.43.27-.29.59-.36.78-.36.2 0 .39.01.56.01.18 0 .42-.07.66.5.24.59.82 2.01.9 2.16.07.15.12.32.02.51-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.02 1.12.99 2.06 1.3 2.35 1.45.29.15.46.12.63-.07.17-.2.73-.85.93-1.14.2-.29.39-.24.66-.15.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.13.07.71-.17 1.39z" />
          </svg>
        </div>
      );
    case "instagram":
      return (
        <div
          className={`${className} rounded-lg bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] flex items-center justify-center shrink-0`}
        >
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5 stroke-white fill-none"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" className="fill-white stroke-none" />
          </svg>
        </div>
      );
    case "youtube":
      return (
        <div
          className={`${className} rounded-lg bg-[#FF0000] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
            <polygon points="10,8 16,12 10,16" />
          </svg>
        </div>
      );
    case "spotify":
      return (
        <div
          className={`${className} rounded-lg bg-[#1DB954] flex items-center justify-center shrink-0`}
        >
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5 stroke-black fill-none"
            strokeWidth="2.1"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M5.5 9.5c4.3-1.3 9.3-1 13 1.1" />
            <path d="M6.5 13c3.5-1 7.5-.7 10.6.9" />
            <path d="M7.5 16.2c2.7-.7 5.7-.5 8.1.7" />
          </svg>
        </div>
      );
    case "chrome":
      return (
        <div
          className={`${className} rounded-lg bg-white flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="#FABB05" />
            <path d="M12 3a9 9 0 0 1 7.79 4.5H12a4.5 4.5 0 0 0-3.9 2.25L4.21 5.25A8.98 8.98 0 0 1 12 3z" fill="#EA4335" />
            <path d="M4.21 5.25L8.1 12a4.5 4.5 0 0 0 3.9 2.25l-3.9 6.75A9 9 0 0 1 4.21 5.25z" fill="#34A853" />
            <circle cx="12" cy="12" r="3.6" fill="#4285F4" stroke="#FFFFFF" strokeWidth="1.2" />
          </svg>
        </div>
      );
    case "playstore":
      return (
        <div
          className={`${className} rounded-lg bg-[#1E293B] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
            <path d="M4.5 3.8v16.4l9.2-8.2L4.5 3.8z" fill="#00D2FF" />
            <path d="M4.5 3.8l9.2 8.2 3.1-3.1L6.2 2.9c-.9-.5-1.7 0-1.7.9z" fill="#00F076" />
            <path d="M13.7 12l-9.2 8.2c0 .9.8 1.4 1.7.9l10.6-6-3.1-3.1z" fill="#FF3A44" />
            <path d="M16.8 8.9L13.7 12l3.1 3.1 3.2-1.8c.9-.5.9-1.9 0-2.5l-3.2-1.9z" fill="#FFC900" />
          </svg>
        </div>
      );
    case "twitter":
      return (
        <div
          className={`${className} rounded-lg bg-black border border-white/20 flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </div>
      );
    case "snapchat":
      return (
        <div
          className={`${className} rounded-lg bg-[#FFFC00] flex items-center justify-center shrink-0 shadow-inner`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-black stroke-black" strokeWidth="0.5" aria-hidden="true">
            <path d="M12 3c-3.1 0-5.5 2.1-5.5 5.2 0 .8.2 1.8.4 2.4-.4.2-1.1.5-1.5 1-.4.5-.3 1.1 0 1.4.3.4.9.5 1.5.4-.1.6-.2 1.2-.2 1.8 0 1.2 1 1.9 2 2.1-.4.4-1.2.8-2 1-.5.1-.8.5-.6.9.2.4.7.5 1.4.4 1.3-.2 2.6-.8 3.5-1.8.9 1 2.2 1.6 3.5 1.8.7.1 1.2 0 1.4-.4.2-.4-.1-.8-.6-.9-.8-.2-1.6-.6-2-1 1-.2 2-.9 2-2.1 0-.6-.1-1.2-.2-1.8.6.1 1.2 0 1.5-.4.3-.3.4-.9 0-1.4-.4-.5-1.1-.8-1.5-1 .2-.6.4-1.6.4-2.4C17.5 5.1 15.1 3 12 3z" />
          </svg>
        </div>
      );
    case "linkedin":
      return (
        <div
          className={`${className} rounded-lg bg-[#0A66C2] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
            <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.67 1.67 0 1 0 0-3.34 1.67 1.67 0 0 0 0 3.34m1.39 9.74v-8.37H5.07v8.37h2.78z" />
          </svg>
        </div>
      );
    case "duckduckgo":
      return (
        <div
          className={`${className} rounded-lg bg-[#DE5833] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 4.5c1.66 0 3 1.34 3 3 0 .35-.06.68-.17 1H17c.55 0 1 .45 1 1s-.45 1-1 1h-1.5c-.32 1.15-1.36 2-2.5 2H12v2.5c0 .28-.22.5-.5.5s-.5-.22-.5-.5V15h-1c-.55 0-1-.45-1-1s.45-1 1-1h1.5c.32-1.15 1.36-2 2.5-2 .55 0 1-.45 1-1s-.45-1-1-1c-.28 0-.5.22-.5.5 0 .28-.22.5-.5.5s-.5-.22-.5-.5c0-.83.67-1.5 1.5-1.5z" />
          </svg>
        </div>
      );
    case "qwen":
      return (
        <div
          className={`${className} rounded-lg bg-gradient-to-tr from-[#6366F1] to-[#A855F7] flex items-center justify-center shrink-0 font-bold text-white text-xs`}
        >
          Q
        </div>
      );
    case "aliexpress":
      return (
        <div
          className={`${className} rounded-lg bg-[#FF4747] flex items-center justify-center shrink-0 font-bold text-white text-xs tracking-tighter`}
        >
          Ali
        </div>
      );
    case "acode":
      return (
        <div
          className={`${className} rounded-lg bg-[#0F172A] border border-cyan-500/40 flex items-center justify-center shrink-0 font-mono font-bold text-cyan-400 text-xs`}
        >
          &lt;/&gt;
        </div>
      );
    case "afpintegra":
      return (
        <div
          className={`${className} rounded-lg bg-[#002D72] flex items-center justify-center shrink-0 font-bold text-white text-[10px]`}
        >
          AFP
        </div>
      );
    case "b612":
      return (
        <div
          className={`${className} rounded-lg bg-gradient-to-tr from-[#00E5FF] to-[#00B0FF] flex items-center justify-center shrink-0 font-bold text-white text-xs`}
        >
          B
        </div>
      );
    case "zoho":
      return (
        <div
          className={`${className} rounded-lg bg-[#D32F2F] flex items-center justify-center shrink-0 font-bold text-white text-xs`}
        >
          Z
        </div>
      );
    case "ionos":
      return (
        <div
          className={`${className} rounded-lg bg-[#001E46] flex items-center justify-center shrink-0 font-bold text-white text-[10px]`}
        >
          1&amp;1
        </div>
      );
    case "virtunum":
      return (
        <div
          className={`${className} rounded-lg bg-[#1E1B4B] border border-indigo-500/30 flex items-center justify-center shrink-0 font-bold text-indigo-400 text-xs`}
        >
          VN
        </div>
      );
    case "telegram":
      return (
        <div
          className={`${className} rounded-lg bg-[#2AABEE] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 0 0-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z" />
          </svg>
        </div>
      );
    case "tiktok":
      return (
        <div
          className={`${className} rounded-lg bg-black border border-white/20 flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.31 6.31 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.21 8.21 0 0 0 4.77 1.51V6.75a4.8 4.8 0 0 1-1-.06z" />
          </svg>
        </div>
      );
    case "facebook":
      return (
        <div
          className={`${className} rounded-lg bg-[#1877F2] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
          </svg>
        </div>
      );
    case "messenger":
      return (
        <div
          className={`${className} rounded-lg bg-gradient-to-tr from-[#006AFF] to-[#00B2FF] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.8 7.04v3.46l3.32-1.82c.9.25 1.87.39 2.88.39 5.52 0 10-4.03 10-9s-4.48-9-10-9zm1.06 12.14l-2.67-2.85-5.21 2.85 5.73-6.09 2.74 2.85 5.14-2.85-5.73 6.09z" />
          </svg>
        </div>
      );
    case "netflix":
      return (
        <div
          className={`${className} rounded-lg bg-black border border-red-600/30 flex items-center justify-center shrink-0 font-bold text-red-600 text-sm`}
        >
          N
        </div>
      );
    case "reddit":
      return (
        <div
          className={`${className} rounded-lg bg-[#FF4500] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
            <circle cx="12" cy="12" r="7" />
          </svg>
        </div>
      );
    case "discord":
      return (
        <div
          className={`${className} rounded-lg bg-[#5865F2] flex items-center justify-center shrink-0`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028z" />
          </svg>
        </div>
      );
    case "pinterest":
      return (
        <div
          className={`${className} rounded-lg bg-[#E60023] flex items-center justify-center shrink-0 font-bold text-white text-xs`}
        >
          P
        </div>
      );
  }
}
