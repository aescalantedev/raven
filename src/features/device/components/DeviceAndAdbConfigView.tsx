import {
  CheckCircle2,
  Hash,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Wifi,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PanelCard } from "../../../core/components/PanelCard";
import { StatusBadge } from "../../../core/components/StatusBadge";
import { deviceService } from "../../../services/ipc/deviceService";
import type { UseAdbDevicesState } from "../hooks/useAdbDevices";
import {
  formatAdbStateLabel,
  formatConnectionMethodLabel,
  resolveDeviceDisplayName,
} from "../models/device.model";

interface DeviceAndAdbConfigViewProps {
  adbState: UseAdbDevicesState;
}

type WirelessTab = "qr" | "code" | "connect";

interface QrSessionCredentials {
  serviceName: string;
  password: string;
  qrPayload: string;
}

function generateQrSession(): QrSessionCredentials {
  const randomSuffix = Math.floor(100000 + Math.random() * 900000).toString();
  const randomPin = Math.floor(100000 + Math.random() * 900000).toString();
  const serviceName = `studio-raven-${randomSuffix}`;
  const password = randomPin;
  const qrPayload = `WIFI:T:ADB;S:${serviceName};P:${password};;`;
  return { serviceName, password, qrPayload };
}

export function DeviceAndAdbConfigView({ adbState }: DeviceAndAdbConfigViewProps) {
  const {
    devices,
    selectedListItem,
    deviceDetails,
    isRefreshingList,
    isLoadingDetails,
    selectDevice,
    refreshNow,
  } = adbState;

  const [activeTab, setActiveTab] = useState<WirelessTab>("qr");
  const [qrSession, setQrSession] = useState<QrSessionCredentials>(() =>
    generateQrSession(),
  );
  const [qrStatus, setQrStatus] = useState<
    "waiting" | "paired_connected" | "paired_only"
  >("waiting");
  const [qrMessage, setQrMessage] = useState<string>(
    "Escanea este código QR desde Opciones de desarrollador -> Depuración inalámbrica.",
  );

  // Quick connection state after pairing
  const [pairedDeviceIp, setPairedDeviceIp] = useState<string | null>(null);
  const [quickPort, setQuickPort] = useState<string>("");
  const [isConnectingQuick, setIsConnectingQuick] = useState<boolean>(false);

  // Manual 6-digit pairing state
  const [pairEndpoint, setPairEndpoint] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [isSubmittingWireless, setIsSubmittingWireless] = useState(false);

  // Direct adb connect state
  const [connectEndpoint, setConnectEndpoint] = useState("");

  // Shared wireless feedback
  const [wirelessFeedback, setWirelessFeedback] = useState<{
    type: "success" | "error";
    text: string;
    details?: string | null;
  } | null>(null);

  const qrPollInFlightRef = useRef(false);

  const handleRegenerateQr = useCallback(() => {
    setQrSession(generateQrSession());
    setQrStatus("waiting");
    setPairedDeviceIp(null);
    setQuickPort("");
    setQrMessage(
      "Escanea este código QR desde Opciones de desarrollador -> Depuración inalámbrica.",
    );
    setWirelessFeedback(null);
  }, []);

  // Poll mDNS while on the QR tab and waiting for scan
  useEffect(() => {
    if (activeTab !== "qr" || qrStatus !== "waiting") {
      return;
    }

    let cancelled = false;
    const intervalId = window.setInterval(async () => {
      if (qrPollInFlightRef.current || cancelled) {
        return;
      }
      qrPollInFlightRef.current = true;
      try {
        const res = await deviceService.pollQrPairingSession(
          qrSession.serviceName,
          qrSession.password,
        );
        if (cancelled) {
          return;
        }
        if (res.ok) {
          if (res.data.state === "paired_and_connected") {
            setQrStatus("paired_connected");
            setQrMessage(res.data.message);
            void refreshNow();
          } else if (res.data.state === "paired_only") {
            setQrStatus("paired_only");
            setQrMessage(res.data.message);
            const rawEndpoint = res.data.pairedEndpoint || res.data.message || "";
            const match = rawEndpoint.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
            if (match) {
              setPairedDeviceIp(match[1]);
              setConnectEndpoint(`${match[1]}:`);
            }
            void refreshNow();
          }
        }
      } finally {
        qrPollInFlightRef.current = false;
      }
    }, 2_500);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [activeTab, qrSession.password, qrSession.serviceName, qrStatus, refreshNow]);

  const handlePairWithCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setWirelessFeedback(null);
    setIsSubmittingWireless(true);
    try {
      const res = await deviceService.pairWirelessDevice(pairEndpoint, pairingCode);
      if (res.ok) {
        setWirelessFeedback({
          type: "success",
          text: res.data.message,
        });
        setPairingCode("");
        if (res.data.connectedEndpoint) {
          setConnectEndpoint(res.data.connectedEndpoint);
        } else if (res.data.pairedEndpoint || pairEndpoint) {
          const raw = res.data.pairedEndpoint || pairEndpoint;
          const match = raw.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
          if (match) {
            setPairedDeviceIp(match[1]);
            setConnectEndpoint(`${match[1]}:`);
          }
        }
        await refreshNow();
      } else {
        setWirelessFeedback({
          type: "error",
          text: res.error.message,
          details: res.error.details,
        });
      }
    } finally {
      setIsSubmittingWireless(false);
    }
  };

  const handleQuickConnect = async () => {
    if (!pairedDeviceIp || !quickPort.trim()) return;
    setIsConnectingQuick(true);
    setWirelessFeedback(null);
    try {
      const fullEndpoint = `${pairedDeviceIp}:${quickPort.trim()}`;
      const res = await deviceService.connectWirelessDevice(fullEndpoint);
      if (res.ok) {
        setQrStatus("paired_connected");
        setQrMessage(`Dispositivo conectado en ${fullEndpoint}.`);
        setWirelessFeedback({
          type: "success",
          text: `Conectado exitosamente a ${fullEndpoint}.`,
        });
        await refreshNow();
      } else {
        setWirelessFeedback({
          type: "error",
          text: res.error.message,
          details: res.error.details,
        });
      }
    } finally {
      setIsConnectingQuick(false);
    }
  };

  const handleDirectConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setWirelessFeedback(null);
    setIsSubmittingWireless(true);
    try {
      const res = await deviceService.connectWirelessDevice(connectEndpoint);
      if (res.ok) {
        setWirelessFeedback({
          type: "success",
          text: res.data.message,
        });
        await refreshNow();
      } else {
        setWirelessFeedback({
          type: "error",
          text: res.error.message,
          details: res.error.details,
        });
      }
    } finally {
      setIsSubmittingWireless(false);
    }
  };

  return (
    <div className="grid grid-cols-12 gap-4 h-full w-full min-h-0 min-w-0">
      {/* Left column: Detected ADB Devices & Hardware Sheet */}
      <div className="col-span-7 flex flex-col gap-4 min-h-0 min-w-0">
        <PanelCard
          title="Dispositivos Android detectados"
          icon={<Smartphone className="w-4 h-4" />}
          headerRight={
            <button
              type="button"
              onClick={() => void refreshNow()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-raven-elevated border border-raven-border hover:border-raven-accent/50 text-[11px] font-medium text-raven-text transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isRefreshingList ? "animate-spin text-raven-accent" : "text-raven-muted"
                }`}
              />
              <span>Refrescar lista</span>
            </button>
          }
          className="flex-1 min-h-0"
          bodyClassName="flex flex-col min-h-0 gap-3"
        >
          {devices.length === 0 ? (
            <div className="flex-1 rounded-xl bg-raven-elevated/45 border border-raven-border p-6 flex flex-col items-center justify-center text-center space-y-2">
              <Smartphone className="w-8 h-8 text-raven-muted" />
              <div className="text-[13.5px] font-semibold text-raven-text">
                No se detectaron dispositivos conectados
              </div>
              <p className="text-[11.5px] text-raven-muted max-w-md leading-relaxed">
                Conecta tu teléfono mediante cable USB o utiliza el panel derecho para
                vincularlo por red inalámbrica mediante código QR o código de 6 dígitos.
              </p>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto raven-scroll space-y-2 pr-1">
              {devices.map((item) => {
                const isSelected = selectedListItem?.serial === item.serial;
                const stateBadge = formatAdbStateLabel(item.state);
                return (
                  <div
                    key={item.serial}
                    className={`rounded-xl border p-3.5 transition-all flex items-center justify-between gap-4 ${
                      isSelected
                        ? "bg-raven-accent/12 border-raven-accent/45"
                        : "bg-raven-elevated/65 border-raven-border hover:border-raven-accent/30"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="text-[13.5px] font-semibold text-raven-text truncate">
                          {item.modelHint ?? item.serial}
                        </span>
                        <StatusBadge
                          label={stateBadge.label}
                          variant={stateBadge.variant}
                          size="xs"
                        />
                        {isSelected && (
                          <span className="text-[10.5px] font-medium text-raven-accent">
                            (Seleccionado)
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] font-mono text-raven-muted flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Serial: {item.serial}</span>
                        <span>
                          Transporte: {formatConnectionMethodLabel(item.connectionMethod)}
                        </span>
                        {item.transportId && (
                          <span>Transport ID: {item.transportId}</span>
                        )}
                      </div>

                      {item.state === "unauthorized" && (
                        <div className="flex items-center gap-1.5 text-[11px] text-raven-warning pt-1">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Pendiente de confirmación en la pantalla del teléfono Android.
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {isSelected ? (
                        <button
                          type="button"
                          onClick={() => void selectDevice(null)}
                          className="px-3 py-1.5 rounded-lg bg-raven-surface border border-raven-border hover:border-raven-muted text-[11.5px] font-medium text-raven-muted hover:text-raven-text transition-colors"
                        >
                          Deseleccionar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void selectDevice(item.serial)}
                          className="px-3 py-1.5 rounded-lg bg-raven-accent hover:bg-raven-accent/90 text-[#0A0A0D] text-[11.5px] font-semibold transition-colors"
                        >
                          Seleccionar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PanelCard>

        {/* Selected device hardware sheet */}
        <PanelCard
          title="Ficha técnica del dispositivo seleccionado"
          icon={<Wifi className="w-4 h-4" />}
          className="shrink-0"
          bodyClassName="pt-1 pb-3.5"
        >
          {!selectedListItem ? (
            <div className="text-[12px] text-raven-muted py-3">
              Ningún dispositivo seleccionado. Elige un dispositivo de la lista superior
              para consultar sus propiedades mediante ADB.
            </div>
          ) : !selectedListItem.isAuthorized ? (
            <div className="text-[12px] text-raven-warning py-3">
              El dispositivo seleccionado ({selectedListItem.serial}) requiere autorización
              en el teléfono Android para consultar sus propiedades de hardware.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 text-[11.5px]">
              <div className="rounded-lg bg-raven-elevated border border-raven-border p-2.5">
                <div className="text-raven-muted text-[10.5px]">Nombre / Modelo</div>
                <div className="text-raven-text font-semibold mt-0.5 truncate">
                  {resolveDeviceDisplayName(selectedListItem, deviceDetails)}
                </div>
              </div>
              <div className="rounded-lg bg-raven-elevated border border-raven-border p-2.5">
                <div className="text-raven-muted text-[10.5px]">Fabricante / Marca</div>
                <div className="text-raven-text font-semibold mt-0.5 truncate">
                  {deviceDetails?.manufacturer ?? deviceDetails?.brand ?? "No disponible"}
                </div>
              </div>
              <div className="rounded-lg bg-raven-elevated border border-raven-border p-2.5">
                <div className="text-raven-muted text-[10.5px]">Versión de Android</div>
                <div className="text-raven-text font-semibold mt-0.5 truncate">
                  {deviceDetails?.androidVersion
                    ? `Android ${deviceDetails.androidVersion} (SDK ${
                        deviceDetails.sdkInt ?? "?"
                      })`
                    : isLoadingDetails
                      ? "Consultando..."
                      : "No disponible"}
                </div>
              </div>
              <div className="rounded-lg bg-raven-elevated border border-raven-border p-2.5">
                <div className="text-raven-muted text-[10.5px]">Serial ADB</div>
                <div className="text-raven-text font-mono font-semibold mt-0.5 truncate">
                  {selectedListItem.serial}
                </div>
              </div>
              <div className="rounded-lg bg-raven-elevated border border-raven-border p-2.5">
                <div className="text-raven-muted text-[10.5px]">Nivel de Batería</div>
                <div className="text-raven-success font-semibold mt-0.5 truncate">
                  {deviceDetails?.batteryLevel !== null &&
                  deviceDetails?.batteryLevel !== undefined
                    ? `${deviceDetails.batteryLevel}% (${
                        deviceDetails.isCharging ? "Cargando" : "Descargando"
                      })`
                    : "No disponible"}
                </div>
              </div>
              <div className="rounded-lg bg-raven-elevated border border-raven-border p-2.5">
                <div className="text-raven-muted text-[10.5px]">Última actualización</div>
                <div className="text-raven-text font-mono mt-0.5 truncate">
                  {deviceDetails?.updatedAtEpochMs
                    ? new Date(deviceDetails.updatedAtEpochMs).toLocaleTimeString()
                    : "--:--:--"}
                </div>
              </div>
            </div>
          )}
        </PanelCard>
      </div>

      {/* Right column: Wireless ADB Pairing (QR Code + 6-Digit Code + Direct Connect) */}
      <div className="col-span-5 flex flex-col gap-4 min-h-0 min-w-0">
        <PanelCard
          title="Conexión Inalámbrica ADB"
          icon={<QrCode className="w-4 h-4" />}
          className="flex-1 min-h-0"
          bodyClassName="flex flex-col justify-between min-h-0 gap-4"
        >
          <div className="space-y-4 flex-1 min-h-0 flex flex-col">
            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-raven-bg border border-raven-border shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("qr");
                  setWirelessFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11.5px] font-medium transition-all ${
                  activeTab === "qr"
                    ? "bg-raven-accent text-[#0A0A0D] font-semibold"
                    : "text-raven-muted hover:text-raven-text"
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Código QR</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("code");
                  setWirelessFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11.5px] font-medium transition-all ${
                  activeTab === "code"
                    ? "bg-raven-accent text-[#0A0A0D] font-semibold"
                    : "text-raven-muted hover:text-raven-text"
                }`}
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Código PIN</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("connect");
                  setWirelessFeedback(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[11.5px] font-medium transition-all ${
                  activeTab === "connect"
                    ? "bg-raven-accent text-[#0A0A0D] font-semibold"
                    : "text-raven-muted hover:text-raven-text"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Conectar IP</span>
              </button>
            </div>

            {/* Tab 1: QR Code Pairing */}
            {activeTab === "qr" && (
              <div className="flex-1 flex flex-col items-center justify-between rounded-xl bg-raven-elevated/60 border border-raven-border p-4 text-center">
                <div className="space-y-1">
                  <div className="text-[13px] font-semibold text-raven-text">
                    Vincular dispositivo con código QR
                  </div>
                  <p className="text-[11px] text-raven-muted max-w-xs leading-relaxed">
                    En tu Android ve a{" "}
                    <span className="text-raven-text font-medium">
                      Opciones de desarrollador &gt; Depuración inalámbrica &gt; Vincular con código QR
                    </span>
                    .
                  </p>
                </div>

                {/* Crisp White Card for Scannable QR Code */}
                <div className="p-3.5 rounded-2xl bg-white shadow-[0_10px_30px_rgba(0,0,0,0.5)] my-2">
                  <QRCodeSVG
                    value={qrSession.qrPayload}
                    size={168}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#0A0A0D"
                  />
                </div>

                {/* Live mDNS Listener Status */}
                <div className="w-full space-y-2">
                  <div className="rounded-lg bg-raven-bg/80 border border-raven-border px-3 py-2 flex items-center justify-between text-[11px]">
                    <span className="text-raven-muted font-mono truncate">
                      ID: {qrSession.serviceName}
                    </span>
                    <span className="text-raven-gold font-mono font-semibold">
                      PIN: {qrSession.password}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 text-[11.5px] min-w-0">
                      {qrStatus === "waiting" ? (
                        <Loader2 className="w-3.5 h-3.5 text-raven-accent animate-spin shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-raven-success shrink-0" />
                      )}
                      <span
                        className={`truncate ${
                          qrStatus === "waiting" ? "text-raven-muted" : "text-raven-success font-medium"
                        }`}
                      >
                        {qrMessage}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleRegenerateQr}
                      className="inline-flex items-center gap-1 text-[11px] text-raven-accent hover:underline shrink-0 font-medium"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Nuevo QR</span>
                    </button>
                  </div>

                  {qrStatus === "paired_only" && (
                    <div className="rounded-xl bg-raven-accent/10 border border-raven-accent/30 p-3 space-y-2 text-left animate-in fade-in duration-200">
                      <div className="flex items-center justify-between text-[11.5px] text-raven-accent font-medium">
                        <span>Paso final: Introduce el puerto mostrado en tu teléfono</span>
                      </div>
                      <p className="text-[11px] text-raven-muted leading-relaxed">
                        En la pantalla de Depuración inalámbrica de tu móvil, copia los 5 dígitos que aparecen en Dirección IP y puerto:
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 flex items-center bg-raven-bg border border-raven-border focus-within:border-raven-accent rounded-lg px-2.5 py-1.5 text-[12px] font-mono text-raven-text">
                          <span className="text-raven-muted font-semibold">{pairedDeviceIp || "192.168.x.x"}:</span>
                          <input
                            type="text"
                            placeholder="Puerto (ej. 39545)"
                            value={quickPort}
                            onChange={(e) => setQuickPort(e.target.value.replace(/\D/g, ""))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleQuickConnect();
                              }
                            }}
                            className="flex-1 bg-transparent border-0 outline-none px-1 text-raven-text font-mono placeholder:text-raven-muted/50"
                            autoFocus
                          />
                        </div>
                        <button
                          type="button"
                          disabled={isConnectingQuick || !quickPort.trim()}
                          onClick={() => void handleQuickConnect()}
                          className="px-4 py-2 bg-raven-accent hover:bg-raven-accent/90 disabled:opacity-50 text-[#0A0A0D] font-semibold text-[12px] rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                        >
                          {isConnectingQuick ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <span>Conectar</span>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab 2: 6-Digit Pairing Code (`adb pair`) */}
            {activeTab === "code" && (
              <form
                onSubmit={(e) => void handlePairWithCode(e)}
                className="flex-1 flex flex-col justify-between rounded-xl bg-raven-elevated/60 border border-raven-border p-4 space-y-3"
              >
                <div className="space-y-3">
                  <div>
                    <div className="text-[13px] font-semibold text-raven-text">
                      Vincular con código de 6 dígitos
                    </div>
                    <p className="text-[11px] text-raven-muted mt-0.5 leading-relaxed">
                      En tu teléfono selecciona{" "}
                      <span className="text-raven-text font-medium">
                        Vincular dispositivo con código de vinculación
                      </span>{" "}
                      e introduce la dirección IP:Puerto y el código mostrado.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pair-endpoint"
                      className="block text-[11.5px] font-medium text-raven-text"
                    >
                      Dirección IP y Puerto de vinculación
                    </label>
                    <input
                      id="pair-endpoint"
                      type="text"
                      required
                      value={pairEndpoint}
                      onChange={(e) => setPairEndpoint(e.target.value)}
                      placeholder="Ej. 192.168.1.42:39123"
                      className="w-full bg-raven-bg border border-raven-border focus:border-raven-accent rounded-lg px-3 py-2 text-[12px] font-mono text-raven-text placeholder:text-raven-muted/60 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pair-code"
                      className="block text-[11.5px] font-medium text-raven-text"
                    >
                      Código de vinculación Wi-Fi (6 dígitos)
                    </label>
                    <input
                      id="pair-code"
                      type="text"
                      required
                      value={pairingCode}
                      onChange={(e) => setPairingCode(e.target.value)}
                      placeholder="Ej. 482910"
                      className="w-full bg-raven-bg border border-raven-border focus:border-raven-accent rounded-lg px-3 py-2 text-[12px] font-mono text-raven-text placeholder:text-raven-muted/60 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingWireless}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-raven-accent hover:bg-raven-accent/90 disabled:opacity-50 text-[#0A0A0D] font-semibold text-[12px] transition-colors"
                >
                  {isSubmittingWireless ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wifi className="w-4 h-4" />
                  )}
                  <span>Vincular y conectar</span>
                </button>
              </form>
            )}

            {/* Tab 3: Direct `adb connect` */}
            {activeTab === "connect" && (
              <form
                onSubmit={(e) => void handleDirectConnect(e)}
                className="flex-1 flex flex-col justify-between rounded-xl bg-raven-elevated/60 border border-raven-border p-4 space-y-3"
              >
                <div className="space-y-3">
                  <div>
                    <div className="text-[13px] font-semibold text-raven-text">
                      Conectar a dispositivo ya vinculado
                    </div>
                    <p className="text-[11px] text-raven-muted mt-0.5 leading-relaxed">
                      Introduce la dirección{" "}
                      <span className="text-raven-text font-medium">IP y Puerto</span>{" "}
                      principal que aparece en la pantalla de{" "}
                      <span className="text-raven-text font-medium">
                        Depuración inalámbrica
                      </span>{" "}
                      (o puerto TCP/IP 5555).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="connect-endpoint"
                      className="block text-[11.5px] font-medium text-raven-text"
                    >
                      Dirección IP y Puerto de conexión
                    </label>
                    <input
                      id="connect-endpoint"
                      type="text"
                      required
                      value={connectEndpoint}
                      onChange={(e) => setConnectEndpoint(e.target.value)}
                      placeholder="Ej. 192.168.1.42:5555 o 192.168.1.42:41885"
                      className="w-full bg-raven-bg border border-raven-border focus:border-raven-accent rounded-lg px-3 py-2 text-[12px] font-mono text-raven-text placeholder:text-raven-muted/60 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingWireless}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-raven-accent hover:bg-raven-accent/90 disabled:opacity-50 text-[#0A0A0D] font-semibold text-[12px] transition-colors"
                >
                  {isSubmittingWireless ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  <span>Conectar dispositivo</span>
                </button>
              </form>
            )}

            {/* Feedback Banner */}
            {wirelessFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 text-[11.5px] space-y-1 ${
                  wirelessFeedback.type === "success"
                    ? "bg-raven-success/12 border-raven-success/30 text-raven-success"
                    : "bg-raven-error/12 border-raven-error/30 text-raven-error"
                }`}
              >
                <div className="font-semibold">{wirelessFeedback.text}</div>
                {wirelessFeedback.details && (
                  <div className="text-[10px] font-mono opacity-85 break-all">
                    {wirelessFeedback.details}
                  </div>
                )}
              </div>
            )}
          </div>
        </PanelCard>
      </div>
    </div>
  );
}
