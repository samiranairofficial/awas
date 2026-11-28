// Plain-words descriptions shared by every screen that lists devices.

import type { Level } from '@/lib/flood-data';

/** "just now", "12 s ago", "3 min ago", "2 h ago". */
export function ago(t: number | null, now: number): string {
  if (!t) return 'never';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** "Water 14 cm, rising. Evacuate in about 8 min." */
export function waterLine(d: {
  waterCm: number | null;
  risePerMin: number | null;
  etaMin: number | null;
  level: Level;
}): string {
  if (d.waterCm === null) return 'No water reading yet.';
  const rising = d.risePerMin !== null && d.risePerMin > 0.3;
  const falling = d.risePerMin !== null && d.risePerMin < -0.3;
  const trend = rising ? 'rising' : falling ? 'falling' : 'steady';
  const eta =
    rising && d.etaMin !== null && d.level !== 'EVACUATE'
      ? ` Evacuate in about ${Math.max(1, Math.round(d.etaMin))} min.`
      : '';
  return `Water ${d.waterCm} cm, ${trend}.${eta}`;
}

/** Whether the physical sensor is talking to the server, in words. */
export function sensorLine(
  d: { online: boolean; lastSeenAt: number | null },
  now: number,
): { text: string; ok: boolean } {
  if (d.online) return { text: 'Sensor online', ok: true };
  if (!d.lastSeenAt) return { text: 'No sensor connected yet', ok: false };
  return { text: `Sensor offline, last seen ${ago(d.lastSeenAt, now)}`, ok: false };
}
