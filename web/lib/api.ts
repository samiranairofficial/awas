// Small helpers shared by the route handlers.

import { NextResponse } from 'next/server';
import { readyFlags } from './flags';
import { DEFAULT_DEVICE_ID, hasDevice } from './flood-state';

export function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

/**
 * Works out which device a request is about: `?device=` in the URL, or
 * `device_id` / `device` in the body. The Mosaico firmware sends neither, so
 * it is the default device.
 *
 * Also makes sure the database and device state are loaded. Returns the device
 * id, or a 404 response for a device that does not exist.
 */
export async function resolveDevice(
  request: Request,
  body?: unknown,
): Promise<{ deviceId: string } | { response: NextResponse }> {
  await readyFlags();
  const fromUrl = new URL(request.url).searchParams.get('device');
  const fields = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const fromBody = [fields.device_id, fields.device].find(
    (v): v is string => typeof v === 'string' && v.trim().length > 0,
  );
  const deviceId = (fromUrl ?? fromBody ?? DEFAULT_DEVICE_ID).trim();
  if (!hasDevice(deviceId)) {
    return { response: bad(`Unknown device: ${deviceId}`, 404) };
  }
  return { deviceId };
}
