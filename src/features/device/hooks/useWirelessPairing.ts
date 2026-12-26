import { useCallback, useEffect, useRef, useState } from "react";
import { deviceService } from "../../../services/ipc/deviceService";
import {
  generateQrSession,
  getLastWirelessEndpoint,
  saveLastWirelessEndpoint,
  type QrSessionCredentials,
} from "../models/wirelessPairing";

export type WirelessPairingTab = "qr" | "code" | "connect";

export interface WirelessPairingFeedback {
  type: "success" | "error";
  text: string;
}

interface UseWirelessPairingOptions {
  isAdbAvailable: boolean;
  onSelectDevice: (serial: string | null) => Promise<void>;
  onRefreshDevices: () => Promise<void>;
}

export function useWirelessPairing({
  isAdbAvailable,
  onSelectDevice,
  onRefreshDevices,
}: UseWirelessPairingOptions) {
  const [activeTab, setActiveTab] = useState<WirelessPairingTab>("qr");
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
  const [feedback, setFeedback] = useState<WirelessPairingFeedback | null>(null);

  const qrPollInFlightRef = useRef(false);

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
        const result = await deviceService.pollQrPairingSession(
          qrSession.serviceName,
          qrSession.password,
        );
        if (cancelled || !result.ok) return;

        if (result.data.state === "paired_and_connected") {
          setQrStatus("paired_connected");
          setQrMessage(result.data.message);
          if (result.data.connectedEndpoint) {
            saveLastWirelessEndpoint(result.data.connectedEndpoint);
            void onSelectDevice(result.data.connectedEndpoint);
          }
          void onRefreshDevices();
        } else if (result.data.state === "paired_only") {
          setQrStatus("paired_only");
          setQrMessage(result.data.message);
          const rawEndpoint = result.data.pairedEndpoint || result.data.message || "";
          const match = rawEndpoint.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})/);
          if (match) {
            setPairedDeviceIp(match[1]);
            setConnectEndpoint(`${match[1]}:`);
          }
          void onRefreshDevices();
        }
      } finally {
        qrPollInFlightRef.current = false;
      }
    }, 2_500);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    isAdbAvailable,
    activeTab,
    qrStatus,
    qrSession,
    onSelectDevice,
    onRefreshDevices,
  ]);

  const handleConnectEndpoint = useCallback(
    async (endpointToUse: string) => {
      const trimmed = endpointToUse.trim();
      if (!trimmed || isSubmitting) return;
      setIsSubmitting(true);
      setFeedback(null);
      try {
        const result = await deviceService.connectWirelessDevice(trimmed);
        if (result.ok) {
          const connected = result.data.connectedEndpoint ?? trimmed;
          saveLastWirelessEndpoint(connected);
          setFeedback({ type: "success", text: result.data.message });
          void onSelectDevice(connected);
          void onRefreshDevices();
        } else {
          setFeedback({ type: "error", text: result.error.message });
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, onSelectDevice, onRefreshDevices],
  );

  const handlePairWithCode = useCallback(async () => {
    if (!pairEndpoint.trim() || !pairingCode.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const result = await deviceService.pairWirelessDevice(
        pairEndpoint.trim(),
        pairingCode.trim(),
      );
      if (result.ok) {
        if (result.data.connectedEndpoint) {
          saveLastWirelessEndpoint(result.data.connectedEndpoint);
          void onSelectDevice(result.data.connectedEndpoint);
        }
        setFeedback({ type: "success", text: result.data.message });
        void onRefreshDevices();
      } else {
        setFeedback({ type: "error", text: result.error.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [pairEndpoint, pairingCode, isSubmitting, onSelectDevice, onRefreshDevices]);

  const handleQuickPortConnect = useCallback(async () => {
    if (!pairedDeviceIp || !quickPort.trim() || isConnectingQuick) return;
    const endpoint = `${pairedDeviceIp}:${quickPort.trim()}`;
    setIsConnectingQuick(true);
    setFeedback(null);
    try {
      const result = await deviceService.connectWirelessDevice(endpoint);
      if (result.ok) {
        saveLastWirelessEndpoint(endpoint);
        setFeedback({ type: "success", text: result.data.message });
        void onSelectDevice(endpoint);
        void onRefreshDevices();
      } else {
        setFeedback({ type: "error", text: result.error.message });
      }
    } finally {
      setIsConnectingQuick(false);
    }
  }, [pairedDeviceIp, quickPort, isConnectingQuick, onSelectDevice, onRefreshDevices]);

  return {
    activeTab,
    setActiveTab,
    qrSession,
    qrStatus,
    qrMessage,
    pairedDeviceIp,
    quickPort,
    setQuickPort,
    isConnectingQuick,
    pairEndpoint,
    setPairEndpoint,
    pairingCode,
    setPairingCode,
    connectEndpoint,
    setConnectEndpoint,
    isSubmitting,
    lastEndpoint,
    feedback,
    handleRegenerateQr,
    handleConnectEndpoint,
    handlePairWithCode,
    handleQuickPortConnect,
  };
}
