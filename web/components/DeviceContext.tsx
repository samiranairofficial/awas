'use client';

import { createContext, useContext, useState } from 'react';
import { DEFAULT_DEVICE_ID } from '@/lib/constants';

const DeviceContext = createContext<string>(DEFAULT_DEVICE_ID);

/** Tells everything inside which kiosk it is showing. */
export function DeviceProvider({
  deviceId,
  children,
}: {
  deviceId: string;
  children: React.ReactNode;
}) {
  return <DeviceContext.Provider value={deviceId}>{children}</DeviceContext.Provider>;
}

export function useDeviceId(): string {
  return useContext(DeviceContext);
}

/** The kiosk state and controls route for one device. */
export function kioskUrl(deviceId: string): string {
  return `/api/kiosk?device=${encodeURIComponent(deviceId)}`;
}

/**
 * For pages opened on their own (resident app, contact phone, camera sensor):
 * the device comes from `?device=` in the address, or is the first kiosk.
 */
export function useDeviceParam(): string {
  const [deviceId] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_DEVICE_ID;
    return new URLSearchParams(window.location.search).get('device') || DEFAULT_DEVICE_ID;
  });
  return deviceId;
}
