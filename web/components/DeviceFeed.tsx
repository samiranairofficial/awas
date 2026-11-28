'use client';

import { useEffect, useState } from 'react';
import { Video, VideoOff } from 'lucide-react';

interface FeedMeta {
  t: number;
  cm: number | null;
  rotate: number;
}

/** A picture older than this is no longer "live". */
const LIVE_WITHIN_MS = 8000;

/**
 * Live picture from the Mosaico's camera, refreshed about once a second (the
 * device sends one frame a second). Says so plainly when there is no picture.
 * Fills the width of whatever holds it: the kiosk panel puts it under the level card.
 */
export function DeviceFeed() {
  const [meta, setMeta] = useState<FeedMeta | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const tick = async () => {
      setNow(Date.now());
      try {
        const res = await fetch('/api/device-feed?meta=1', { cache: 'no-store' });
        setMeta(res.ok ? await res.json() : null);
      } catch {
        setMeta(null);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const hasPicture = !!meta && meta.t > 0;
  const live = hasPicture && now - meta.t < LIVE_WITHIN_MS;
  const seconds = hasPicture ? Math.max(0, Math.round((now - meta.t) / 1000)) : null;
  const sideways = meta?.rotate === 90 || meta?.rotate === 270;

  return (
    <aside
      aria-label="Device camera"
      className="w-full overflow-hidden rounded-2xl border border-neutral-700 bg-neutral-950 text-white"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold uppercase tracking-widest"
      >
        <span className="flex items-center gap-2">
          {live ? <Video className="h-4 w-4" aria-hidden="true" /> : <VideoOff className="h-4 w-4" aria-hidden="true" />}
          Device camera
        </span>
        <span className={`rounded-full px-2 py-0.5 normal-case tracking-normal ${live ? 'bg-red-600' : 'bg-neutral-700'}`}>
          {live ? 'Live' : hasPicture ? `Last picture ${seconds} s ago` : 'No picture'}
        </span>
      </button>

      {open && (
        <div className="relative flex h-40 items-center justify-center bg-black md:h-48">
          {hasPicture ? (
            // The picture changes every second, so the optimised image component does not fit.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/device-feed?t=${meta.t}`}
              alt="Latest picture from the device camera"
              className={`max-h-full max-w-full object-contain ${live ? '' : 'opacity-50'}`}
              style={{ transform: `rotate(${meta.rotate}deg)${sideways ? ' scale(0.75)' : ''}` }}
            />
          ) : (
            <p className="px-6 text-center text-sm text-neutral-300">
              No picture from the device yet. The Mosaico camera sends one when it is on and connected.
            </p>
          )}
          {hasPicture && meta.cm !== null && (
            <span className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-0.5 text-xs tabular-nums">
              Water line {meta.cm} cm
            </span>
          )}
        </div>
      )}
    </aside>
  );
}
