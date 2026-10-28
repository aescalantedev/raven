import type { InstalledAndroidApp } from "../models/app.model";

/**
 * Preview dataset of installed Android applications matching the visual reference.
 */
export const MOCK_INSTALLED_APPS: InstalledAndroidApp[] = [
  {
    id: "app-whatsapp",
    name: "WhatsApp",
    packageName: "com.whatsapp",
    sizeLabel: "222 MB",
    brand: "whatsapp",
    category: "user",
  },
  {
    id: "app-instagram",
    name: "Instagram",
    packageName: "com.instagram.android",
    sizeLabel: "312 MB",
    brand: "instagram",
    category: "user",
  },
  {
    id: "app-youtube",
    name: "YouTube",
    packageName: "com.google.android.youtube",
    sizeLabel: "268 MB",
    brand: "youtube",
    category: "user",
  },
  {
    id: "app-spotify",
    name: "Spotify",
    packageName: "com.spotify.music",
    sizeLabel: "140 MB",
    brand: "spotify",
    category: "user",
  },
  {
    id: "app-chrome",
    name: "Chrome",
    packageName: "com.android.chrome",
    sizeLabel: "198 MB",
    brand: "chrome",
    category: "system",
  },
  {
    id: "app-playstore",
    name: "Google Play Store",
    packageName: "com.android.vending",
    sizeLabel: "84 MB",
    brand: "playstore",
    category: "system",
  },
];
