export type BrandIconKey =
  | "whatsapp"
  | "instagram"
  | "youtube"
  | "spotify"
  | "chrome"
  | "playstore"
  | "twitter"
  | "snapchat"
  | "linkedin"
  | "duckduckgo"
  | "qwen"
  | "aliexpress"
  | "acode"
  | "afpintegra"
  | "b612"
  | "zoho"
  | "ionos"
  | "virtunum"
  | "telegram"
  | "tiktok"
  | "facebook"
  | "messenger"
  | "netflix"
  | "reddit"
  | "discord"
  | "pinterest";

export type AppCategoryFilter = "all" | "user" | "system";

export interface InstalledAndroidApp {
  id: string;
  name: string;
  packageName: string;
  sizeLabel: string;
  brand: BrandIconKey;
  category: "user" | "system";
}
