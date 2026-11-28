'use client';

import { useEffect, useState } from 'react';
import { Video } from 'lucide-react';
import type { Level } from '@/lib/flood-data';

/** The gauge in the drawing reads from 0 to this many cm. */
const GAUGE_TOP_CM = 20;

const WATER_COLOUR: Record<Level, string> = {
  SAFE: '#0e7490',
  WATCH: '#b45309',
  EVACUATE: '#b91c1c',
};

/**
 * A stand-in for the camera on a kiosk that has no real device. Only the first
 * kiosk is a real Mosaico; every other kiosk is simulated, so its picture is a
 * drawing of a gauge with the water at the kiosk's current reading. It is
 * marked "Simulated" so nobody takes it for a real camera.
 */
export function MockFeed({
  deviceId,
  waterCm,
  level,
  watchCm,
  evacuateCm,
}: {
  deviceId: string;
  waterCm: number | null;
  level: Level;
  /** The kiosk's own thresholds, used to place the water when there is no reading. */
  watchCm: number;
  evacuateCm: number;
}) {
  const [open, setOpen] = useState(true);
  const [clock, setClock] = useState('');

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-GB'));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // With no reading yet, draw the water at the level the kiosk is showing.
  const drawn = waterCm ?? (level === 'EVACUATE' ? evacuateCm : level === 'WATCH' ? watchCm : 0);
  const pct = (Math.max(0, Math.min(GAUGE_TOP_CM, drawn)) / GAUGE_TOP_CM) * 100;
  const ticks = Array.from({ length: GAUGE_TOP_CM / 2 + 1 }, (_, i) => i * 2);

  return (
    <aside
      aria-label="Simulated device camera"
      className="w-full overflow-hidden rounded-2xl border border-neutral-700 bg-neutral-950 text-white"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-widest"
      >
        <span className="flex items-center gap-2">
          <Video className="h-4 w-4" aria-hidden="true" />
          Device camera
        </span>
        <span className="rounded-full bg-neutral-700 px-2 py-0.5 normal-case tracking-normal">
          Simulated
        </span>
      </button>

      {open && (
        <div className="relative h-40 bg-black md:h-48">
          {/* The scene: a wall, a staff gauge, and water up to the kiosk's reading. */}
          <div
            role="img"
            aria-label={`Drawing of a water gauge with the water at ${drawn} cm`}
            className="absolute inset-x-0 bottom-3 top-9 bg-neutral-800"
          >
            <div className="absolute inset-y-0 left-1/2 w-9 -translate-x-1/2 bg-neutral-100">
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute left-0 flex items-center gap-1"
                  style={{ bottom: `${(t / GAUGE_TOP_CM) * 100}%`, transform: 'translateY(50%)' }}
                >
                  <span className={`block h-0.5 bg-neutral-900 ${t % 10 === 0 ? 'w-4' : 'w-2.5'}`} />
                  {t % 10 === 0 && t > 0 && t < GAUGE_TOP_CM && (
                    <span className="text-[9px] font-semibold leading-none text-neutral-900">{t}</span>
                  )}
                </div>
              ))}
            </div>
            <div
              className="absolute inset-x-0 bottom-0 border-t-2 border-white/50 transition-[height] duration-700 ease-out"
              style={{ height: `${pct}%`, background: WATER_COLOUR[level], opacity: pct > 0 ? 0.8 : 0 }}
            />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-3 bg-neutral-900" />

          <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] tabular-nums">
            {deviceId} · {clock}
          </span>
          <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px]">
            Simulated picture, not a real camera
          </span>
          <span className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-0.5 text-xs tabular-nums">
            {waterCm === null ? `No reading, drawn at ${level}` : `Water line ${waterCm} cm`}
          </span>
        </div>
      )}
    </aside>
  );
}
