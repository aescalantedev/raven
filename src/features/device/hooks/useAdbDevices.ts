import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AdbDeviceDetails,
  AdbDeviceListItem,
  AdbEnvironmentStatus,
  IpcError,
} from "../../../services/ipc/contracts";
import { deviceService } from "../../../services/ipc/deviceService";

const LIST_POLL_INTERVAL_MS = 4_000;
const DETAILS_REFRESH_THROTTLE_MS = 30_000;

export interface UseAdbDevicesState {
  adbStatus: AdbEnvironmentStatus | null;
  devices: AdbDeviceListItem[];
  selectedSerial: string | null;
  selectedListItem: AdbDeviceListItem | null;
  deviceDetails: AdbDeviceDetails | null;
  isInitialLoading: boolean;
  isRefreshingList: boolean;
  isLoadingDetails: boolean;
  isManuallyDisconnected: boolean;
  lastError: IpcError | null;
  selectDevice: (serial: string | null) => Promise<void>;
  disconnectCurrentDevice: () => Promise<void>;
  refreshNow: () => Promise<void>;
  updateCustomAdbPath: (customPath: string | null) => Promise<boolean>;
}

export function useAdbDevices(): UseAdbDevicesState {
  const [adbStatus, setAdbStatus] = useState<AdbEnvironmentStatus | null>(null);
  const [devices, setDevices] = useState<AdbDeviceListItem[]>([]);
  const [selectedSerial, setSelectedSerial] = useState<string | null>(null);
  const [deviceDetails, setDeviceDetails] = useState<AdbDeviceDetails | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isRefreshingList, setIsRefreshingList] = useState<boolean>(false);
  const [isLoadingDetails, setIsLoadingDetails] = useState<boolean>(false);
  const [isManuallyDisconnected, setIsManuallyDisconnected] = useState<boolean>(false);
  const [lastError, setLastError] = useState<IpcError | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const listInFlightRef = useRef<boolean>(false);
  const detailsInFlightRef = useRef<boolean>(false);
  const userDeselectedRef = useRef<boolean>(false);
  const lastDetailsFetchRef = useRef<{
    serial: string | null;
    timestampMs: number;
  }>({ serial: null, timestampMs: 0 });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchDetailsForSerial = useCallback(
    async (serial: string, force: boolean) => {
      if (detailsInFlightRef.current) {
        return;
      }

      const now = Date.now();
      const cache = lastDetailsFetchRef.current;
      if (
        !force &&
        cache.serial === serial &&
        now - cache.timestampMs < DETAILS_REFRESH_THROTTLE_MS
      ) {
        return;
      }

      detailsInFlightRef.current = true;
      if (isMountedRef.current) {
        setIsLoadingDetails(true);
      }

      try {
        const res = await deviceService.getDeviceDetails(serial);
        if (!isMountedRef.current) {
          return;
        }

        if (res.ok) {
          setDeviceDetails(res.data);
          setLastError(null);
          lastDetailsFetchRef.current = {
            serial,
            timestampMs: Date.now(),
          };
        } else {
          setDeviceDetails(null);
          setLastError(res.error);
        }
      } finally {
        detailsInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsLoadingDetails(false);
        }
      }
    },
    [],
  );

  const pollDevices = useCallback(
    async (forceDetails: boolean) => {
      if (listInFlightRef.current) {
        return;
      }

      listInFlightRef.current = true;
      if (isMountedRef.current) {
        setIsRefreshingList(true);
      }

      try {
        const envRes = await deviceService.getEnvironmentStatus();
        if (!isMountedRef.current) {
          return;
        }

        if (!envRes.ok) {
          setLastError(envRes.error);
          setIsInitialLoading(false);
          return;
        }

        setAdbStatus(envRes.data);

        if (!envRes.data.available) {
          setDevices([]);
          setSelectedSerial(null);
          setDeviceDetails(null);
          lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
          if (envRes.data.error) {
            setLastError({
              command: "get_adb_environment_status",
              code: envRes.data.error.code,
              message: envRes.data.error.message,
              details: envRes.data.error.details ?? null,
            });
          }
          setIsInitialLoading(false);
          return;
        }

        const listRes = await deviceService.listDevices();
        if (!isMountedRef.current) {
          return;
        }

        if (!listRes.ok) {
          setLastError(listRes.error);
          setIsInitialLoading(false);
          return;
        }

        const snapshot = listRes.data;
        setDevices(snapshot.devices);

        let resolvedSelectedSerial = snapshot.selectedSerial;

        if (snapshot.devices.length === 0) {
          userDeselectedRef.current = false;
          setIsManuallyDisconnected(false);
        }

        // Auto-select the first authorized device if none is currently selected.
        if (!resolvedSelectedSerial && !userDeselectedRef.current) {
          const firstAuthorized = snapshot.devices.find((d) => d.isAuthorized);
          if (firstAuthorized) {
            resolvedSelectedSerial = firstAuthorized.serial;
            const autoRes = await deviceService.selectDevice(firstAuthorized.serial);
            if (!isMountedRef.current) {
              return;
            }
            if (autoRes.ok && autoRes.data) {
              resolvedSelectedSerial = autoRes.data;
            }
          }
        }

        setSelectedSerial(resolvedSelectedSerial);

        if (!resolvedSelectedSerial) {
          setDeviceDetails(null);
          lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
          setLastError(null);
          setIsInitialLoading(false);
          return;
        }

        const activeItem = snapshot.devices.find(
          (d) => d.serial === resolvedSelectedSerial,
        );

        if (!activeItem) {
          setDeviceDetails(null);
          lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
          setIsInitialLoading(false);
          return;
        }

        if (activeItem.state === "device") {
          const needsInitialDetails =
            lastDetailsFetchRef.current.serial !== activeItem.serial;
          await fetchDetailsForSerial(
            activeItem.serial,
            forceDetails || needsInitialDetails,
          );
        } else {
          setDeviceDetails(null);
          lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
        }

        if (isMountedRef.current) {
          setIsInitialLoading(false);
        }
      } finally {
        listInFlightRef.current = false;
        if (isMountedRef.current) {
          setIsRefreshingList(false);
        }
      }
    },
    [fetchDetailsForSerial],
  );

  useEffect(() => {
    void pollDevices(true);

    const intervalId = window.setInterval(() => {
      void pollDevices(false);
    }, LIST_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [pollDevices]);

  const selectDevice = useCallback(
    async (serial: string | null) => {
      const manuallyClearing = serial === null;
      userDeselectedRef.current = manuallyClearing;
      setIsManuallyDisconnected(manuallyClearing);
      const res = await deviceService.selectDevice(serial);
      if (!isMountedRef.current) {
        return;
      }

      if (!res.ok) {
        setLastError(res.error);
        return;
      }

      const confirmedSerial = res.data;
      setSelectedSerial(confirmedSerial);
      setLastError(null);

      if (!confirmedSerial) {
        setDeviceDetails(null);
        lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
        return;
      }

      const matching = devices.find((d) => d.serial === confirmedSerial);
      if (matching && matching.state === "device") {
        await fetchDetailsForSerial(confirmedSerial, true);
      } else {
        setDeviceDetails(null);
        lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
      }
    },
    [devices, fetchDetailsForSerial],
  );

  const refreshNow = useCallback(async () => {
    await pollDevices(true);
  }, [pollDevices]);

  const updateCustomAdbPath = useCallback(
    async (customPath: string | null): Promise<boolean> => {
      const res = await deviceService.setCustomAdbPath(customPath);
      if (!isMountedRef.current) {
        return false;
      }

      if (!res.ok) {
        setLastError(res.error);
        return false;
      }

      setAdbStatus(res.data);
      setLastError(null);
      await pollDevices(true);
      return res.data.available;
    },
    [pollDevices],
  );

  const selectedListItem =
    devices.find((d) => d.serial === selectedSerial) ?? null;

  const disconnectCurrentDevice = useCallback(async () => {
    const current = selectedListItem;
    userDeselectedRef.current = true;
    setIsManuallyDisconnected(true);

    if (
      current &&
      (current.connectionMethod === "wireless" || current.serial.includes(":"))
    ) {
      await deviceService.disconnectWirelessDevice(current.serial);
    }
    await deviceService.selectDevice(null);

    if (!isMountedRef.current) return;
    setSelectedSerial(null);
    setDeviceDetails(null);
    lastDetailsFetchRef.current = { serial: null, timestampMs: 0 };
    await pollDevices(true);
  }, [selectedListItem, pollDevices]);

  return {
    adbStatus,
    devices,
    selectedSerial,
    selectedListItem,
    deviceDetails,
    isInitialLoading,
    isRefreshingList,
    isLoadingDetails,
    isManuallyDisconnected,
    lastError,
    selectDevice,
    disconnectCurrentDevice,
    refreshNow,
    updateCustomAdbPath,
  };
}
