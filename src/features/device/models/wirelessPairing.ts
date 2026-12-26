export interface QrSessionCredentials {
  serviceName: string;
  password: string;
  qrPayload: string;
}

export function generateQrSession(): QrSessionCredentials {
  const randomSuffix = Math.floor(100000 + Math.random() * 900000).toString();
  const randomPin = Math.floor(100000 + Math.random() * 900000).toString();
  const serviceName = `studio-raven-${randomSuffix}`;
  const password = randomPin;
  const qrPayload = `WIFI:T:ADB;S:${serviceName};P:${password};;`;
  return { serviceName, password, qrPayload };
}

const LAST_WIFI_ENDPOINT_KEY = "raven_last_wifi_endpoint";

export function getLastWirelessEndpoint(): string | null {
  try {
    const val = localStorage.getItem(LAST_WIFI_ENDPOINT_KEY);
    return val && val.includes(":") ? val : null;
  } catch {
    return null;
  }
}

export function saveLastWirelessEndpoint(endpoint: string): void {
  if (!endpoint || !endpoint.includes(":")) return;
  try {
    localStorage.setItem(LAST_WIFI_ENDPOINT_KEY, endpoint.trim());
  } catch {
    // Ignore storage write errors
  }
}
