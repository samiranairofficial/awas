// Forwards the device's readings to a second backend (Ash's web dashboard), so its
// map shows the real Mosaico live. Fire-and-forget; failures never affect the device.
import { snapshot } from './flood-state';

const g = globalThis as unknown as { __fwdLast?: number };

export function forwardReading(extra: Record<string, unknown> = {}) {
  const url = process.env.FORWARD_LEVEL_URL;
  if (!url) return;
  const now = Date.now();
  if (now - (g.__fwdLast ?? 0) < 1000) return; // at most once a second
  g.__fwdLast = now;
  const s = snapshot();
  const body = {
    device_id: process.env.FORWARD_DEVICE_ID ?? 'kiosk-1',
    level: s.level,
    water_cm: s.waterCm,
    hazard: s.hazard,
    ...extra,
  };
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((r) => { if (!r.ok) console.warn('[forward] dashboard replied', r.status); })
    .catch((err) => console.warn('[forward] dashboard unreachable:', err?.message ?? err));
}
