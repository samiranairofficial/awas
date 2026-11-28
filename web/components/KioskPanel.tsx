'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { KioskSnapshot } from '@/lib/flood-state';
import { FLOOD_STEPS, type Lang, type Level } from '@/lib/flood-data';
import { kioskUrl, useDeviceId } from './DeviceContext';
import { DeviceFeed } from './DeviceFeed';
import { MockFeed } from './MockFeed';
import { DEFAULT_DEVICE_ID } from '@/lib/constants';

const LEVEL_STYLE: Record<Level, { bg: string; label: Record<Lang, string> }> = {
  SAFE: { bg: '#15803d', label: { ms: 'SELAMAT', en: 'SAFE', zh: '安全', ta: 'பாதுகாப்பு' } },
  WATCH: { bg: '#d97706', label: { ms: 'WASPADA', en: 'WATCH', zh: '警戒', ta: 'எச்சரிக்கை' } },
  EVACUATE: { bg: '#dc2626', label: { ms: 'PINDAH SEKARANG', en: 'EVACUATE NOW', zh: '立即撤离', ta: 'உடனே வெளியேறு' } },
};

const LANG_BUTTONS: { lang: Lang; label: string }[] = [
  { lang: 'ms', label: 'BM' },
  { lang: 'zh', label: '中文' },
  { lang: 'ta', label: 'தமிழ்' },
  { lang: 'en', label: 'EN' },
];

const RESIDENT_URL = process.env.NEXT_PUBLIC_RESIDENT_URL ?? '';

const NEXT_LEVEL: Record<Level, Level> = { SAFE: 'WATCH', WATCH: 'EVACUATE', EVACUATE: 'SAFE' };

async function send(deviceId: string, body: Record<string, unknown>) {
  const res = await fetch(kioskUrl(deviceId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await res.json()) as KioskSnapshot;
}

export function KioskPanel({
  compact = false,
}: {
  compact?: boolean;
}) {
  const deviceId = useDeviceId();
  const [snap, setSnap] = useState<KioskSnapshot | null>(null);
  const post = useCallback(
    (body: Record<string, unknown>) => send(deviceId, body),
    [deviceId],
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(kioskUrl(deviceId), { cache: 'no-store' });
      if (!res.ok) return;
      setSnap(await res.json());
    } catch {
      // Server restarting; keep the last state on screen.
    }
  }, [deviceId]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
  }, [refresh]);

  // Hidden demo keys. Safety net if a sensor misbehaves on stage.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const act = (body: Record<string, unknown>) => post(body).then(setSnap);
      switch (e.key) {
        case '1': act({ action: 'level', level: 'SAFE' }); break;
        case '2': act({ action: 'level', level: 'WATCH' }); break;
        case '3': act({ action: 'level', level: 'EVACUATE' }); break;
        case '4': act({ action: 'hazard', hazard: 'fire' }); break;
        case '5': act({ action: 'hazard', hazard: 'flood' }); break;
        case 'ArrowUp': e.preventDefault(); act({ action: 'water', delta: 1 }); break;
        case 'ArrowDown': e.preventDefault(); act({ action: 'water', delta: -1 }); break;
        case 'p': act({ action: 'power', out: !snap?.powerOut }); break;
        case 'g': act({ action: 'presence' }); break;
        case 'r': act({ action: 'reset' }); break;
        default: break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snap?.powerOut, post]);

  if (!snap) return null;

  const fire = snap.hazard === 'fire';
  const style = LEVEL_STYLE[snap.level];
  const bg = fire ? '#c2410c' : style.bg;
  const title = fire
    ? { ms: 'KEBAKARAN', en: 'FIRE', zh: '火灾', ta: 'தீ' }[snap.lang]
    : style.label[snap.lang];
  const steps = fire ? snap.fire.steps.slice(0, 3) : FLOOD_STEPS[snap.level].slice(0, 3);
  const deviceQuery = `?device=${encodeURIComponent(deviceId)}`;
  const night = snap.powerOut;
  const eta = snap.etaMin !== null ? Math.max(1, Math.round(snap.etaMin)) : null;

  return (
    <section
      aria-label="Flood and fire status"
      className={`w-full shrink-0 border-b ${night ? 'border-neutral-800 bg-black text-white' : 'border-border bg-card text-foreground'}`}
    >
      <div className={`mx-auto grid w-full max-w-6xl gap-3 px-4 py-3 ${compact ? 'md:grid-cols-[1.3fr_1fr]' : 'md:grid-cols-[1.4fr_1fr] md:py-5'}`}>
        {/* Level card */}
        <div
          className={`flex flex-col justify-between gap-2 rounded-2xl p-4 text-white ${snap.siren ? 'animate-pulse' : ''}`}
          style={{ background: bg, outline: night ? '3px solid white' : 'none' }}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest opacity-90">
              AWAS · {fire ? snap.fire.building : snap.site.name}
            </span>
            <span className="rounded-full bg-black/25 px-2 py-0.5 text-xs">
              {snap.deviceOnline ? 'Sensor online' : 'Sensor offline'}
              {night ? ' · Power out, on battery' : ''}
            </span>
          </div>
          <div className={`font-bold leading-none tracking-tight ${compact ? 'text-4xl' : 'text-5xl md:text-6xl'}`}>
            {title}
          </div>
          {!fire && (
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
              <span>Water: <b>{snap.waterCm ?? '–'} cm</b></span>
              {snap.risePerMin !== null && snap.risePerMin > 0.3 && (
                <span>Rising <b>{snap.risePerMin} cm/min</b></span>
              )}
              {eta !== null && snap.level !== 'EVACUATE' && (
                <span className="rounded bg-black/30 px-2 font-semibold">
                  Evacuate in ~{eta} min at this rate
                </span>
              )}
            </div>
          )}
          <ul className="list-disc space-y-0.5 pl-5 text-sm">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>

        {/* Where to go + nearby areas */}
        <div className={`flex flex-col gap-3 rounded-2xl border p-4 ${night ? 'border-neutral-700' : 'border-border'}`}>
          {fire ? (
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest opacity-70">Way out</div>
              <div className="mt-1 text-lg font-semibold">⬅ {snap.fire.exits}</div>
              <div className="mt-1 text-sm opacity-80">Assembly point: {snap.fire.assembly}</div>
            </div>
          ) : (
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest opacity-70">
                Nearest safe evacuation centre
              </div>
              {snap.centre ? (
                <>
                  <div className="mt-1 text-lg font-semibold leading-snug">
                    {snap.centre.name} · {snap.centre.distanceKm} km
                  </div>
                  <div className="text-sm opacity-80">{snap.centre.route}</div>
                </>
              ) : (
                <div className="mt-1 text-lg font-semibold">
                  All routes cut off. Go to the highest floor and call 999.
                </div>
              )}
            </div>
          )}

          {!fire && (
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest opacity-70">Nearby areas</div>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                {snap.areas.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={a.home}
                    title={a.home ? 'Live from this kiosk' : 'Tap to change (demo)'}
                    onClick={() => post({ action: 'neighbour', area: a.id, level: NEXT_LEVEL[a.level] }).then(setSnap)}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-left text-xs text-white disabled:cursor-default"
                    style={{ background: LEVEL_STYLE[a.level].bg }}
                  >
                    <span className="truncate">{a.name}{a.home ? ' (here)' : ''}</span>
                    <b>{a.level}</b>
                  </button>
                ))}
              </div>
            </div>
          )}

          {RESIDENT_URL && (
            <a
              href={RESIDENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center gap-3 rounded-xl border p-2 ${night ? 'border-neutral-700' : 'border-border'}`}
              title="Open the resident app"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&margin=4&data=${encodeURIComponent(RESIDENT_URL)}`}
                alt="QR code for the resident app"
                width={96}
                height={96}
                className="h-24 w-24 rounded-lg bg-white"
              />
              <div className="text-sm leading-snug">
                <div className="font-semibold">Scan for alerts on your phone</div>
                <div className="opacity-70">Imbas untuk amaran di telefon anda</div>
              </div>
            </a>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {LANG_BUTTONS.map((b) => (
              <button
                key={b.lang}
                type="button"
                onClick={() => post({ action: 'language', lang: b.lang }).then(setSnap)}
                className={`rounded-full border px-3 py-1 text-sm ${snap.lang === b.lang ? 'border-transparent bg-primary text-primary-foreground' : night ? 'border-neutral-600' : 'border-border'}`}
                aria-pressed={snap.lang === b.lang}
              >
                {b.label}
              </button>
            ))}
            <span className="ml-auto flex gap-3 text-[11px] opacity-70">
              <Link href="/" className="underline">All kiosks</Link>
              <a href={`/resident${deviceQuery}`} target="_blank" rel="noopener" className="underline">Resident app</a>
              <a href={`/contact${deviceQuery}`} target="_blank" rel="noopener" className="underline">Contact phone</a>
              <a href={`/sensor${deviceQuery}`} target="_blank" rel="noopener" className="underline">Camera sensor</a>
              <span>Sample data</span>
            </span>
          </div>
        </div>

        {/* Device camera: second row, under the level card. Only the first kiosk is a
            real Mosaico with a camera; every other kiosk shows a simulated picture. */}
        <div className="md:col-start-1">
          {deviceId === DEFAULT_DEVICE_ID ? (
            <DeviceFeed />
          ) : (
            <MockFeed
              deviceId={deviceId}
              waterCm={snap.waterCm}
              level={snap.level}
              watchCm={snap.config.watchCm}
              evacuateCm={snap.config.evacuateCm}
            />
          )}
        </div>
      </div>
    </section>
  );
}
