import { useEffect, useState } from "react";
import { BrandAppIcon } from "../../../core/components/BrandAppIcon";
import { appsIpcService } from "../../../services/ipc/appsIpc.service";
import type { BrandIconKey } from "../models/app.model";

interface AppIconBadgeProps {
  packageName: string;
  displayName: string;
  brandHint?: string | null;
  selectedSerial?: string | null;
  className?: string;
  size?: "sm" | "md" | "lg";
}

const KNOWN_BRANDS = new Set<string>([
  "whatsapp",
  "instagram",
  "youtube",
  "spotify",
  "chrome",
  "playstore",
  "twitter",
  "snapchat",
  "linkedin",
  "duckduckgo",
  "qwen",
  "aliexpress",
  "acode",
  "afpintegra",
  "b612",
  "zoho",
  "ionos",
  "virtunum",
  "telegram",
  "tiktok",
  "facebook",
  "messenger",
  "netflix",
  "reddit",
  "discord",
  "pinterest",
]);

// Shared in-memory cache across app views to avoid duplicate ADB queries
const inMemoryIconCache = new Map<string, string | null>();
const inFlightRequests = new Map<string, Promise<string | null>>();

export function AppIconBadge({
  packageName,
  displayName,
  brandHint,
  selectedSerial,
  className = "",
  size = "md",
}: AppIconBadgeProps) {
  const [iconDataUrl, setIconDataUrl] = useState<string | null>(() => {
    return inMemoryIconCache.get(packageName) ?? null;
  });
  const [imgError, setImgError] = useState(false);

  const isBrand = brandHint != null && KNOWN_BRANDS.has(brandHint);

  useEffect(() => {
    if (isBrand) return;

    if (inMemoryIconCache.has(packageName)) {
      setIconDataUrl(inMemoryIconCache.get(packageName) ?? null);
      return;
    }

    if (!selectedSerial) return;

    let isMounted = true;

    // Deduplicate in-flight promises for the same package
    let req = inFlightRequests.get(packageName);
    if (!req) {
      req = appsIpcService
        .getPackageIcon(packageName, selectedSerial)
        .then((res) => {
          const url = res.ok ? res.data : null;
          inMemoryIconCache.set(packageName, url);
          inFlightRequests.delete(packageName);
          return url;
        })
        .catch(() => {
          inMemoryIconCache.set(packageName, null);
          inFlightRequests.delete(packageName);
          return null;
        });
      inFlightRequests.set(packageName, req);
    }

    req.then((url) => {
      if (isMounted && url) {
        setIconDataUrl(url);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [packageName, selectedSerial, isBrand]);

  const sizeClasses = {
    sm: "w-6 h-6 text-[10px] rounded-md",
    md: "w-8 h-8 text-[11px] rounded-lg",
    lg: "w-10 h-10 text-sm rounded-xl",
  }[size];

  // 1. Vector brand icon
  if (isBrand) {
    return (
      <BrandAppIcon
        brand={brandHint as BrandIconKey}
        className={`${sizeClasses} ${className}`}
      />
    );
  }

  // 2. Real extracted APK icon from ADB
  if (iconDataUrl && !imgError) {
    return (
      <img
        src={iconDataUrl}
        alt={displayName}
        onError={() => setImgError(true)}
        className={`${sizeClasses} object-contain bg-raven-elevated/40 border border-raven-border/80 p-0.5 shrink-0 ${className}`}
      />
    );
  }

  // 3. Fallback initials badge
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || packageName.slice(0, 2).toUpperCase();

  return (
    <div
      className={`${sizeClasses} bg-raven-elevated border border-raven-border flex items-center justify-center font-bold text-raven-accent shrink-0 uppercase select-none ${className}`}
    >
      {initials}
    </div>
  );
}
