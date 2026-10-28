export interface ResourceMetricGauge {
  id: "battery" | "ram" | "storage";
  label: string;
  percentage: number | null;
  sublabel?: string;
  tone: "success" | "accent" | "warning" | "neutral";
}

export type ActivityEventKind =
  | "screenshot"
  | "apk-install"
  | "adb-command"
  | "device-connected";

export interface ActivityLogEntry {
  id: string;
  kind: ActivityEventKind;
  title: string;
  detail: string;
  timestamp: string;
}
