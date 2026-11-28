'use client';

import { useEffect, useState } from 'react';
import { Video } from 'lucide-react';
import type { Level } from '@/lib/flood-data';

/** A reading of this many cm or more fills the drawing to its deepest. */
const DEEPEST_CM = 20;

/**
 * A stand-in for the camera on a kiosk that has no real device. Only the first
 * kiosk is a real Mosaico; every other kiosk is simulated, so its picture is a
 * drawn street scene, as a fixed camera would see it, with floodwater at the
 * kiosk's current reading. It is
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
  // In the drawing the road ends at 200 and the deepest water reaches 90 above that.
  const waterPx = (Math.max(0, Math.min(DEEPEST_CM, drawn)) / DEEPEST_CM) * 90;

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
          {/* The scene: a street as a fixed camera would see it, with water up to the kiosk's reading. */}
          <svg
            viewBox="0 0 640 200"
            preserveAspectRatio="xMidYMax slice"
            className="absolute inset-0 h-full w-full"
            role="img"
            aria-label={`Drawing of a street with floodwater at ${drawn} cm`}
          >
            <defs>
              <linearGradient id="mock-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#56606e" />
                <stop offset="1" stopColor="#a3abb5" />
              </linearGradient>
              <linearGradient id="mock-water" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#8a7350" />
                <stop offset="1" stopColor="#5c4a30" />
              </linearGradient>
              <radialGradient id="mock-vignette" cx="0.5" cy="0.5" r="0.75">
                <stop offset="0.6" stopColor="#000" stopOpacity="0" />
                <stop offset="1" stopColor="#000" stopOpacity="0.55" />
              </radialGradient>
            </defs>

            <rect width="640" height="200" fill="url(#mock-sky)" />
            {/* Far buildings */}
            <path d="M0 140V92h46V70h58v34h44V58h40v82zM430 140V84h52V62h36v30h60V76h62v64z" fill="#737c88" />

            {/* Block of flats */}
            <rect x="40" y="26" width="176" height="114" fill="#c9c2b4" />
            <rect x="40" y="26" width="176" height="6" fill="#8d8779" />
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3, 4, 5].map((col) => (
                <rect
                  key={`${row}-${col}`}
                  x={52 + col * 27}
                  y={40 + row * 22}
                  width="16"
                  height="12"
                  fill={(row * 5 + col * 3) % 7 === 0 ? '#f1d98a' : '#3d4753'}
                />
              )),
            )}
            <rect x="116" y="122" width="24" height="18" fill="#4a3f33" />

            {/* Shop row */}
            <rect x="380" y="84" width="230" height="56" fill="#b9b1a3" />
            <rect x="380" y="78" width="230" height="8" fill="#7d7669" />
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <rect x={390 + i * 74} y="98" width="62" height="8" fill={['#9b2c2c', '#1f5f8b', '#2f6b3a'][i]} />
                <rect x={394 + i * 74} y="108" width="34" height="24" fill="#3d4753" />
                <rect x={432 + i * 74} y="108" width="16" height="32" fill="#4a3f33" />
              </g>
            ))}

            {/* Street lamp */}
            <rect x="296" y="44" width="4" height="106" fill="#2b2f36" />
            <rect x="296" y="44" width="30" height="4" fill="#2b2f36" />
            <rect x="318" y="48" width="12" height="4" fill="#f1e3a8" />

            {/* Pavement and road */}
            <rect y="140" width="640" height="10" fill="#8f8a80" />
            <rect y="150" width="640" height="50" fill="#3a3d42" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <rect key={i} x={20 + i * 96} y="176" width="44" height="3" fill="#b8b8b0" />
            ))}

            {/* Parked car, for a sense of how deep the water is */}
            <path d="M222 166v-12l12-2 10-12h40l12 12 14 3v11z" fill="#7a2f2f" />
            <path d="M247 142l-8 10h24v-10zM267 142v10h24l-9-10z" fill="#3d4753" />
            <circle cx="244" cy="166" r="7" fill="#17181a" />
            <circle cx="292" cy="166" r="7" fill="#17181a" />

            {/* Floodwater */}
            <g
              style={{
                transform: `translateY(${-waterPx}px)`,
                transition: 'transform 0.8s ease-out',
                opacity: waterPx > 0 ? 1 : 0,
              }}
            >
              <rect y="200" width="640" height="100" fill="url(#mock-water)" opacity="0.9" />
              {[0, 1, 2, 3].map((i) => (
                <path
                  key={i}
                  d={`M${-60 + i * 30} ${206 + i * 9}q30 -3 60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0t60 0`}
                  fill="none"
                  stroke="#d8c9a8"
                  strokeOpacity={0.45 - i * 0.08}
                  strokeWidth="1.2"
                />
              ))}
            </g>

            <rect width="640" height="200" fill="url(#mock-vignette)" />
          </svg>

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
