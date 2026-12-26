import {
  AlertTriangle,
  CheckCircle2,
  Hash,
  Image as ImageIcon,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  Settings,
  ShieldAlert,
  Usb,
  Wifi,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState } from "react";
import ravenLogo from "../../../assets/raven-logo.png";
import { deviceService } from "../../../services/ipc/deviceService";
import type { UseAdbDevicesState } from "../hooks/useAdbDevices";
import {
  generateQrSession,
  getLastWirelessEndpoint,
  saveLastWirelessEndpoint,
  type QrSessionCredentials,
} from "../models/wirelessPairing";

interface ConnectDeviceGateViewProps {
  adbState: UseAdbDevicesState;
  onOpenOfflineModule: (module: "captures" | "settings") => void;
}

type WirelessTab = "qr" | "code" | "connect";

export function ConnectDeviceGateView({
  adbState,
  onOpenOfflineModule,
}: ConnectDeviceGateViewProps) {
  const { adbStatus, devices, isRefreshingList, refreshNow, selectDevice } = adbState;

  const [activeTab, setActiveTab] = useState<WirelessTab>("qr");
  const [qrSession, setQrSession] = useState<QrSessionCredentials>(() =>
    generateQrSession(),
  );
  const [qrStatus, setQrStatus] = useState<
    "waiting" | "paired_connected" | "paired_only"
  >("waiting");
  const [qrMessage, setQrMessage] = useState<string>(
    "Escanea desde Opciones de desarrollador → Depuración inalámbrica",
  );

  const [pairedDeviceIp, setPairedDeviceIp] = useState<string | null>(null);
  const [quickPort, setQuickPort] = useState<string>("");
  const [isConnectingQuick, setIsConnectingQuick] = useState<boolean>(false);

  const [pairEndpoint, setPairEndpoint] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [connectEndpoint, setConnectEndpoint] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [lastEndpoint] = useState<string | null>(() => getLastWirelessEndpoint());
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const qrPollInFlightRef = useRef(false);
  const isAdbAvailable = adbStatus === null ? true : adbStatus.available;
  const authorizedDevices = devices.filter((d) => d.isAuthorized);
  const pendingDevice = devices.find((d) => !d.isAuthorized) ?? null;

  const handleRegenerateQr = useCallback(() => {
    setQrSession(generateQrSession());
    setQrStatus("waiting");
    setPairedDeviceIp(null);
    setQuickPort("");
    setQrMessage(
      "Escanea desde Opciones de desarrollador → Depuración inalámbrica",
    );
    setFeedback(null);
  }, []);

  useEffect(() => {
    if (!isAdbAvailable || activeTab !== "qr" || qrStatus !== "waiting") {
      return;
    }

    let cancelled = false;
    const intervalId = window.setInterval(async () => {
      if (qrPollInFlightRef.current || cancelled) return;
      qrPollInFlightRef.current = true;
      try {
        const res = await deviceService.pollQrPairingSession(
          qrSession.serviceName,
          qrSession.password,
        );
        if (cancelled || !res.ok) return;

        if (res.data.state === "paired_and_connected") {
          setQrStatus("paired_connected");
          setQrMessage(res.data.message);
          if (res.data.connectedEndpoint) {
            saveLastWirelessEndpoint(res.data.connectedEndpoint);
            void selectDevice(res.data.connectedEndpoint);
          }
          void refreshNow();
        } else if (res.data.state === "paired_only") {
          setQrStatus("paired_only");
          setQrMessage(res.data.message);
          const raw = res.data.pairedEndpoint || res.data.message || "";
          const match = raw.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
          if (match) {
            setPairedDeviceIp(match[1]);
            setConnectEndpoint(`${match[1]}:`);
          }
          void refreshNow();
        }
      } finally {
        qrPollInFlightRef.current = false;
      }
    }, 2_500);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isAdbAvailable, activeTab, qrStatus, qrSession, refreshNow]);

  const handleConnectEndpoint = async (endpointToUse: string) => {
    const trimmed = endpointToUse.trim();
    if (!trimmed || isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await deviceService.connectWirelessDevice(trimmed);
      if (res.ok) {
        const connected = res.data.connectedEndpoint ?? trimmed;
        saveLastWirelessEndpoint(connected);
        setFeedback({ type: "success", text: res.data.message });
        void selectDevice(connected);
        void refreshNow();
      } else {
        setFeedback({ type: "error", text: res.error.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePairWithCode = async () => {
    if (!pairEndpoint.trim() || !pairingCode.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const res = await deviceService.pairWirelessDevice(
        pairEndpoint.trim(),
        pairingCode.trim(),
      );
      if (res.ok) {
        if (res.data.connectedEndpoint) {
          saveLastWirelessEndpoint(res.data.connectedEndpoint);
          void selectDevice(res.data.connectedEndpoint);
        }
        setFeedback({ type: "success", text: res.data.message });
        void refreshNow();
      } else {
        setFeedback({ type: "error", text: res.error.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickPortConnect = async () => {
    if (!pairedDeviceIp || !quickPort.trim() || isConnectingQuick) return;
    const endpoint = `${pairedDeviceIp}:${quickPort.trim()}`;
    setIsConnectingQuick(true);
    setFeedback(null);
    try {
      const res = await deviceService.connectWirelessDevice(endpoint);
      if (res.ok) {
        saveLastWirelessEndpoint(endpoint);
        setFeedback({ type: "success", text: res.data.message });
        void selectDevice(endpoint);
        void refreshNow();
      } else {
        setFeedback({ type: "error", text: res.error.message });
      }
    } finally {
      setIsConnectingQuick(false);
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-m3-surface text-m3-on-surface flex flex-col justify-between select-none">
      {/* Subtle Material You ambient glow */}
      <div
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[680px] h-[360px] rounded-full blur-3xl opacity-[0.09]"
        style={{
          background:
            "radial-gradient(circle, var(--color-m3-primary) 0%, var(--color-m3-tertiary) 55%, transparent 75%)",
        }}
      />

      {/* Minimalist Top App Bar */}
      <header className="relative z-10 h-16 px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#0D0C12] border border-m3-outline-variant/60 flex items-center justify-center overflow-hidden">
            <img src={ravenLogo} alt="Raven" className="w-7 h-7 object-contain" />
          </div>
          <div>
            <div className="text-[13px] font-semibold tracking-[0.22em] text-m3-tertiary leading-none">
              RAVEN
            </div>
            <div className="text-[10.5px] text-m3-on-surface-variant mt-1 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isAdbAvailable ? "bg-raven-success" : "bg-m3-error"
                }`}
              />
              <span>
                {adbStatus === null
                  ? "Iniciando ADB..."
                  : isAdbAvailable
                    ? `ADB v${adbStatus.version ?? "activo"}`
                    : "ADB no encontrado"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshNow()}
            disabled={isRefreshingList}
            aria-label="Detectar dispositivos"
            className="px-3.5 py-2 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 text-[12px] font-medium text-m3-on-surface flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshingList ? "animate-spin text-m3-primary" : "text-m3-on-surface-variant"}`}
            />
            <span>Detectar</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenOfflineModule("captures")}
            aria-label="Abrir galería de capturas"
            title="Galería de Capturas"
            className="w-9 h-9 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 flex items-center justify-center text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onOpenOfflineModule("settings")}
            aria-label="Abrir ajustes"
            title="Ajustes"
            className="w-9 h-9 rounded-full bg-m3-surface-container hover:bg-m3-surface-container-high border border-m3-outline-variant/60 flex items-center justify-center text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-m3-primary"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Centered Minimalist Main Content */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto raven-scroll px-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-[880px] flex flex-col gap-5 py-4">
          {/* Hero Title + Quick Reconnect */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-1">
            <div>
              <h1 className="text-[28px] font-semibold tracking-tight text-m3-on-surface leading-tight">
                Conecta tu Android
              </h1>
              <p className="text-[13.5px] text-m3-on-surface-variant mt-1">
                Enchufa el cable USB o vincula por Wi-Fi para iniciar tu espacio de trabajo.
              </p>
            </div>

            {lastEndpoint && isAdbAvailable && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleConnectEndpoint(lastEndpoint)}
                className="px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary text-[12.5px] font-semibold flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer shrink-0 shadow-sm disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-m3-primary"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wifi className="w-4 h-4" />
                )}
                <span>Reconectar {lastEndpoint}</span>
              </button>
            )}
          </div>

          {/* Contextual Alerts (only shown when needed) */}
          {!isAdbAvailable && (
            <div className="rounded-[24px] bg-m3-error-container/60 border border-m3-error/40 px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-m3-error shrink-0" />
                <div className="text-[12.5px] text-m3-on-error-container">
                  <strong>ADB no disponible.</strong> Configura la ruta del binario para detectar
                  dispositivos.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenOfflineModule("settings")}
                className="px-4 py-1.5 rounded-full bg-m3-error text-m3-surface text-[12px] font-semibold shrink-0 cursor-pointer"
              >
                Ir a Ajustes
              </button>
            </div>
          )}

          {/* Authorized Devices Ready to Enter (if user manually deselected) */}
          {authorizedDevices.length > 0 && (
            <div className="rounded-[24px] bg-m3-primary-container/35 border border-m3-primary/40 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-m3-primary shrink-0" />
                <div className="text-[12.5px] text-m3-on-surface">
                  <strong>{authorizedDevices.length} dispositivo(s) listo(s).</strong>{" "}
                  Selecciona uno para abrir el espacio de trabajo:
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {authorizedDevices.map((dev) => (
                  <button
                    key={dev.serial}
                    type="button"
                    onClick={() => void selectDevice(dev.serial)}
                    className="px-4 py-1.5 rounded-full bg-m3-primary text-m3-on-primary text-[12px] font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {dev.modelHint ?? dev.serial}
                  </button>
                ))}
              </div>
            </div>
          )}

          {pendingDevice && (
            <div className="rounded-[24px] bg-m3-tertiary-container/50 border border-m3-tertiary/40 px-5 py-3.5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-m3-tertiary shrink-0" />
                <div className="text-[12.5px] text-m3-on-tertiary-container">
                  <strong>Autorización pendiente</strong> en{" "}
                  <span className="font-semibold">
                    {pendingDevice.modelHint ?? pendingDevice.serial}
                  </span>
                  . Acepta el diálogo <em>"¿Permitir depuración USB?"</em> en tu teléfono.
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-m3-surface-container text-[11px] font-mono text-m3-tertiary border border-m3-tertiary/30 shrink-0">
                {pendingDevice.serial}
              </span>
            </div>
          )}

          {feedback && (
            <div
              className={`px-4 py-2.5 rounded-2xl border text-[12px] font-medium flex items-center gap-2 ${
                feedback.type === "success"
                  ? "bg-raven-success/15 border-raven-success/30 text-raven-success"
                  : "bg-m3-error-container/60 border-m3-error/40 text-m3-on-error-container"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Unified Material 3 Bento Card */}
          <div className="rounded-[28px] bg-m3-surface-container border border-m3-outline-variant/60 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
            {/* Left: USB Cable */}
            <section className="md:col-span-5 p-6 md:p-7 flex flex-col justify-between gap-6 border-b md:border-b-0 md:border-r border-m3-outline-variant/50">
              <div>
                <div className="flex items-center gap-3 mb-5">
                  <div className="w-10 h-10 rounded-2xl bg-m3-tertiary-container text-m3-on-tertiary-container flex items-center justify-center">
                    <Usb className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[15px] font-semibold text-m3-on-surface leading-tight">
                      Cable USB
                    </h2>
                    <p className="text-[11.5px] text-m3-on-surface-variant mt-0.5">
                      Conexión directa sin latencia
                    </p>
                  </div>
                </div>

                <ol className="space-y-3.5 text-[12.5px] text-m3-on-surface-variant">
                  <li className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-m3-surface-container-high text-m3-on-surface text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Habilita <strong className="text-m3-on-surface">Depuración USB</strong> en
                      Opciones de desarrollador.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-m3-surface-container-high text-m3-on-surface text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>Conecta el cable USB al ordenador.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-m3-surface-container-high text-m3-on-surface text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>Acepta el permiso en la pantalla del teléfono.</span>
                  </li>
                </ol>
              </div>

              <div className="flex items-center justify-between text-[11px] text-m3-on-surface-variant pt-4 border-t border-m3-outline-variant/40">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-m3-primary animate-pulse" />
                  Esperando dispositivo...
                </span>
                <span className="font-mono opacity-75">Plug & Play</span>
              </div>
            </section>

            {/* Right: Wi-Fi ADB */}
            <section className="md:col-span-7 p-6 md:p-7 flex flex-col justify-between gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center">
                    <Wifi className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-[15px] font-semibold text-m3-on-surface leading-tight">
                      Wi-Fi ADB
                    </h2>
                    <p className="text-[11.5px] text-m3-on-surface-variant mt-0.5">
                      Android 11+ en la misma red
                    </p>
                  </div>
                </div>

                {/* Material 3 Segmented Pill */}
                <div className="inline-flex p-1 rounded-full bg-m3-surface-container-high border border-m3-outline-variant/50">
                  <button
                    type="button"
                    onClick={() => setActiveTab("qr")}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                      activeTab === "qr"
                        ? "bg-m3-primary-container text-m3-on-primary-container"
                        : "text-m3-on-surface-variant hover:text-m3-on-surface"
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("code")}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                      activeTab === "code"
                        ? "bg-m3-primary-container text-m3-on-primary-container"
                        : "text-m3-on-surface-variant hover:text-m3-on-surface"
                    }`}
                  >
                    <Hash className="w-3.5 h-3.5" />
                    <span>PIN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("connect")}
                    className={`px-3 py-1 rounded-full text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                      activeTab === "connect"
                        ? "bg-m3-primary-container text-m3-on-primary-container"
                        : "text-m3-on-surface-variant hover:text-m3-on-surface"
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>IP</span>
                  </button>
                </div>
              </div>

              {activeTab === "qr" && (
                <div className="flex flex-col sm:flex-row items-center gap-5 my-auto py-1">
                  <div className="p-3 rounded-[20px] bg-white shrink-0 shadow-sm">
                    <QRCodeSVG value={qrSession.qrPayload} size={148} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3 text-center sm:text-left">
                    <p className="text-[12.5px] text-m3-on-surface leading-relaxed">
                      {qrMessage}
                    </p>
                    <div className="text-[11px] text-m3-on-surface-variant font-mono">
                      {qrSession.serviceName}
                    </div>

                    {qrStatus === "paired_only" && pairedDeviceIp && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={quickPort}
                          onChange={(e) => setQuickPort(e.target.value)}
                          placeholder="Puerto (ej. 37541)"
                          className="flex-1 px-3.5 py-1.5 rounded-full bg-m3-surface-container-high border border-m3-outline-variant text-[12px] text-m3-on-surface font-mono focus:outline-none focus:border-m3-primary"
                        />
                        <button
                          type="button"
                          disabled={isConnectingQuick || !quickPort.trim()}
                          onClick={() => void handleQuickPortConnect()}
                          className="px-4 py-1.5 rounded-full bg-m3-primary text-m3-on-primary text-[11.5px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Conectar
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleRegenerateQr}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-m3-surface-container-high hover:bg-m3-surface-container-highest border border-m3-outline-variant/60 text-[11.5px] text-m3-on-surface transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Nuevo código QR</span>
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "code" && (
                <div className="space-y-3 my-auto">
                  <p className="text-[12.5px] text-m3-on-surface-variant">
                    Pulsa <strong className="text-m3-on-surface">Vincular con código</strong> en tu
                    móvil e introduce los datos:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={pairEndpoint}
                      onChange={(e) => setPairEndpoint(e.target.value)}
                      placeholder="192.168.1.50:39123"
                      aria-label="IP y puerto de vinculación"
                      className="px-4 py-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant text-[12px] text-m3-on-surface font-mono focus:outline-none focus:border-m3-primary"
                    />
                    <input
                      type="text"
                      value={pairingCode}
                      onChange={(e) => setPairingCode(e.target.value)}
                      placeholder="PIN (6 dígitos)"
                      aria-label="Código PIN de 6 dígitos"
                      className="px-4 py-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant text-[12px] text-m3-on-surface font-mono focus:outline-none focus:border-m3-primary"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting || !pairEndpoint.trim() || !pairingCode.trim()}
                    onClick={() => void handlePairWithCode()}
                    className="px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Vincular y Conectar</span>
                  </button>
                </div>
              )}

              {activeTab === "connect" && (
                <div className="space-y-3 my-auto">
                  <p className="text-[12.5px] text-m3-on-surface-variant">
                    Introduce la dirección <strong className="text-m3-on-surface">IP:Puerto</strong>{" "}
                    de un dispositivo ya emparejado:
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={connectEndpoint}
                      onChange={(e) => setConnectEndpoint(e.target.value)}
                      onKeyDown={(e) =>
                        e.key === "Enter" && void handleConnectEndpoint(connectEndpoint)
                      }
                      placeholder="192.168.1.50:41235"
                      aria-label="IP y puerto del dispositivo"
                      className="flex-1 px-4 py-2.5 rounded-2xl bg-m3-surface-container-high border border-m3-outline-variant text-[12px] text-m3-on-surface font-mono focus:outline-none focus:border-m3-primary"
                    />
                    <button
                      type="button"
                      disabled={isSubmitting || !connectEndpoint.trim()}
                      onClick={() => void handleConnectEndpoint(connectEndpoint)}
                      className="px-5 py-2.5 rounded-full bg-m3-primary text-m3-on-primary text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Conectar</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* Subtle Bottom Hint */}
      <footer className="relative z-10 h-11 px-6 flex items-center justify-center text-[11px] text-m3-on-surface-variant/75 shrink-0">
        El espacio de trabajo completo se abrirá automáticamente al autorizar el dispositivo.
      </footer>
    </div>
  );
}
