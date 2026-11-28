'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Hand, PersonStanding, RotateCcw, Send, ZapOff } from 'lucide-react';
import { kioskUrl, useDeviceParam } from '@/components/DeviceContext';
import { LevelBadge } from '@/components/awas/LevelBadge';
import { Card, Shell } from '@/components/awas/Shell';
import { ago, sensorLine, waterLine } from '@/components/awas/format';
import { display, INK, LINE, MUTED, STATUS_STYLE, statusOf } from '@/components/awas/theme';
import { useLive } from '@/hooks/use-live';
import type { Lang, Level } from '@/lib/flood-data';
import type { KioskSnapshot } from '@/lib/flood-state';
import type { DeviceSummary } from '@/lib/types';

/**
 * Simulator: stands in for the Mosaico hardware.
 *
 * Readings go to POST /api/level in exactly the shape the firmware sends, so
 * the three-in-a-row rule, the countdown and rerouting behave as they will with
 * the real device. The "jump" and fire buttons use the kiosk controls instead.
 */

interface DeviceReply {
  level: Level;
  hazard: 'flood' | 'fire';
  siren: boolean;
  screen: { color: string; title: string; line: string; sub: string; night: boolean };
}

interface StoredReading {
  t: number;
  waterCm: number | null;
  level: Level;
}

const LEVELS: Level[] = ['SAFE', 'WATCH', 'EVACUATE'];
const NEXT_LEVEL: Record<Level, Level> = { SAFE: 'WATCH', WATCH: 'EVACUATE', EVACUATE: 'SAFE' };
// Touch pads on the device, in the firmware's order.
const PADS: { lang: Lang; label: string }[] = [
  { lang: 'ms', label: 'BM' },
  { lang: 'zh', label: '中文' },
  { lang: 'ta', label: 'தமிழ்' },
  { lang: 'en', label: 'EN' },
];
const SEND_EVERY_MS = 2000;
// Fast enough to count as "rising" under the demo time scale, so the countdown shows.
const POUR_STEP_CM = 1;

const button =
  'inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50';

export default function SimulatorPage() {
  const initial = useDeviceParam();
  const [deviceId, setDeviceId] = useState(initial);
  const devices = useLive<{ devices: DeviceSummary[] }>('/api/devices', 2000);
  const snap = useLive<KioskSnapshot>(kioskUrl(deviceId), 1000);
  // Stable callbacks, so the timers below are not restarted on every render.
  const { refresh: refreshSnap, set: setSnap } = snap;
  const stored = useLive<{ readings: StoredReading[] }>(
    `/api/devices/${encodeURIComponent(deviceId)}?readings=90`,
    3000,
  );
  const [reply, setReply] = useState<DeviceReply | null>(null);
  const [cm, setCm] = useState(0);
  const [auto, setAuto] = useState(false);
  const [pour, setPour] = useState(false);
  const [dark, setDark] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const data = snap.data;
  const emptyMm = data?.config.emptyMm ?? 200;
  const maxCm = Math.max(1, Math.floor(emptyMm / 10) - 1);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Start the slider where this kiosk's water already is.
  const seeded = useRef<string | null>(null);
  useEffect(() => {
    if (!data || data.deviceId !== deviceId || seeded.current === deviceId) return;
    seeded.current = deviceId;
    setCm(Math.min(maxCm, data.waterCm ?? 0));
    setDark(data.powerOut);
  }, [data, deviceId, maxCm]);

  const choose = (id: string) => {
    setAuto(false);
    setPour(false);
    setReply(null);
    setDeviceId(id);
    window.history.replaceState(null, '', `/simulator?device=${encodeURIComponent(id)}`);
  };

  /** One message exactly as the Mosaico sends it. */
  const sendReading = useCallback(
    async (waterCm: number, extra: Record<string, unknown> = {}) => {
      try {
        const res = await fetch(`/api/level?device=${encodeURIComponent(deviceId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            distance_mm: Math.max(1, Math.round(emptyMm - waterCm * 10)),
            light: dark ? 0 : 40,
            pir: false,
            touch: -1,
            button: false,
            ...extra,
          }),
        });
        if (!res.ok) throw new Error(String(res.status));
        setReply(await res.json());
        setNotice(null);
        refreshSnap();
      } catch {
        setNotice('The reading did not reach the server.');
      }
    },
    [deviceId, emptyMm, dark, refreshSnap],
  );

  /** A kiosk control, for things the sensors do not report. */
  const control = useCallback(
    async (body: Record<string, unknown>) => {
      try {
        const res = await fetch(kioskUrl(deviceId), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(String(res.status));
        setSnap(await res.json());
        setNotice(null);
      } catch {
        setNotice('That change did not reach the server.');
      }
    },
    [deviceId, setSnap],
  );

  // Keep sending, like the device does every 2 s. "Pour" raises the water each time.
  const cmRef = useRef(cm);
  useEffect(() => {
    cmRef.current = cm;
  }, [cm]);
  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => {
      let next = cmRef.current;
      if (pour) {
        next = Math.min(maxCm, Math.round((next + POUR_STEP_CM) * 10) / 10);
        setCm(next);
      }
      sendReading(next);
    }, SEND_EVERY_MS);
    return () => clearInterval(id);
  }, [auto, pour, maxCm, sendReading]);

  // What the device's own screen shows, even before the first simulated reading.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/level?device=${encodeURIComponent(deviceId)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (!cancelled && r) setReply(r);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [deviceId, data?.level, data?.hazard, data?.powerOut, data?.centre?.id]);

  const status = data ? statusOf(data.hazard, data.level) : 'SAFE';
  const fire = data?.hazard === 'fire';
  const readings = [...(stored.data?.readings ?? [])].reverse();

  return (
    <Shell title="Simulator" tool>
      <p className="mb-5 max-w-3xl text-sm" style={{ color: MUTED }}>
        Stands in for the device. Readings are sent in the same shape the firmware uses, so the
        server treats them exactly like the real kiosk. Everything here is test input.
      </p>

      {(notice || snap.offline) && (
        <p role="alert" className="mb-4 rounded-xl px-3 py-2 text-sm text-white" style={{ background: INK }}>
          {notice ?? 'Lost contact with the server. Showing the last known state.'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        {/* Which kiosk */}
        <Card title="Kiosk" className="self-start">
          {!devices.data ? (
            <p className="text-sm" style={{ color: MUTED }}>Loading kiosks…</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {devices.data.devices.map((d) => {
                const selected = d.id === deviceId;
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => choose(d.id)}
                      aria-pressed={selected}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left"
                      style={{
                        borderColor: selected ? INK : LINE,
                        boxShadow: selected ? `inset 0 0 0 1px ${INK}` : 'none',
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{d.site.name}</span>
                        <span className="block truncate text-xs" style={{ color: MUTED }}>
                          {d.site.areaName}, {d.site.districtName}
                        </span>
                      </span>
                      <LevelBadge status={statusOf(d.hazard, d.level)} size="sm" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {!data ? (
          <Card>
            <p className="text-sm" style={{ color: MUTED }}>
              {snap.loading ? 'Loading this kiosk…' : `There is no kiosk called "${deviceId}". Pick one from the list.`}
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Result */}
            <Card
              title="What the kiosk is doing"
              aside={<LevelBadge status={status} />}
              className="md:col-span-2"
            >
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <div>
                  <div
                    className="flex aspect-square w-44 flex-col justify-between rounded-2xl p-3 text-white"
                    style={{
                      background: reply?.screen.color ?? STATUS_STYLE[status].bg,
                      outline: reply?.screen.night ? '3px solid #000' : 'none',
                    }}
                    aria-label="What the device screen shows"
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-widest opacity-90">
                      Device screen
                    </span>
                    <span className={`${display.className} text-2xl font-bold leading-none`}>
                      {reply?.screen.title ?? '…'}
                    </span>
                    <span className="text-xs leading-snug">
                      {reply?.screen.line}
                      {reply?.screen.sub ? <span className="mt-1 block font-semibold">{reply.screen.sub}</span> : null}
                    </span>
                  </div>
                  <p className="mt-2 text-xs" style={{ color: MUTED }}>
                    Siren {data.siren ? 'on' : 'off'}
                    {data.powerOut ? ' · on battery' : ''}
                  </p>
                </div>
                <div className="flex flex-col gap-2 text-sm">
                  <p className={`${display.className} text-2xl font-bold leading-tight`}>{data.site.name}</p>
                  <p>{fire ? `Fire reported. Assembly point: ${data.fire.assembly}.` : waterLine(data)}</p>
                  {!fire && (
                    <p>
                      {data.centre
                        ? `Sending people to ${data.centre.name} (${data.centre.distanceKm} km).`
                        : 'All routes are cut off. Telling people to go to the highest floor and call 999.'}
                    </p>
                  )}
                  <p style={{ color: MUTED }}>
                    {sensorLine({ online: data.deviceOnline, lastSeenAt: data.lastSeenAt }, now).text}. Speaking{' '}
                    {PADS.find((p) => p.lang === data.lang)?.label}.{' '}
                    {data.channel ? 'Voice agent is running.' : 'Voice agent is not started.'}
                  </p>
                  <p className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Link href={`/kiosk/${encodeURIComponent(deviceId)}`} target="_blank" className={button} style={{ borderColor: LINE }}>
                      Open this kiosk
                    </Link>
                    <Link href={`/resident?device=${encodeURIComponent(deviceId)}`} target="_blank" className={button} style={{ borderColor: LINE }}>
                      Resident app
                    </Link>
                  </p>
                </div>
              </div>
            </Card>

            {/* Water */}
            <Card title="Water level sensor">
              <label htmlFor="water" className="flex items-baseline justify-between text-sm">
                <span>Water height</span>
                <b className={`${display.className} text-2xl tabular-nums`}>{cm.toFixed(1)} cm</b>
              </label>
              <input
                id="water"
                type="range"
                min={0}
                max={maxCm}
                step={0.5}
                value={cm}
                onChange={(e) => setCm(Number(e.target.value))}
                className="mt-2 w-full"
              />
              <p className="mt-1 flex justify-between text-xs" style={{ color: MUTED }}>
                <span>0</span>
                <span>Watch at {data.config.watchCm} cm</span>
                <span>Evacuate at {data.config.evacuateCm} cm</span>
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={`${button} text-white hover:opacity-90`} style={{ background: INK, borderColor: INK }} onClick={() => sendReading(cm)}>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Send one reading
                </button>
                <button type="button" className={button} style={{ borderColor: LINE }} aria-pressed={auto} onClick={() => setAuto((v) => !v)}>
                  {auto ? 'Stop sending' : 'Send every 2 s'}
                </button>
                <button
                  type="button"
                  className={button}
                  style={{ borderColor: LINE }}
                  aria-pressed={pour}
                  onClick={() => {
                    setPour((v) => !v);
                    setAuto(true);
                  }}
                >
                  {pour ? 'Stop pouring' : 'Pour water in'}
                </button>
              </div>
              <p className="mt-3 text-xs" style={{ color: MUTED }}>
                {auto
                  ? pour
                    ? `Sending a reading every 2 s, ${POUR_STEP_CM} cm higher each time.`
                    : 'Sending this height every 2 s.'
                  : 'The level changes only after three readings in a row agree, so one reading alone does not move it.'}
              </p>

              <p className="mt-4 text-xs font-semibold uppercase tracking-widest" style={{ color: MUTED }}>
                Or jump straight to a level
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {LEVELS.map((level) => (
                  <button key={level} type="button" className={button} style={{ borderColor: LINE }} onClick={() => control({ action: 'level', level })}>
                    <LevelBadge status={level} size="sm" />
                  </button>
                ))}
              </div>
            </Card>

            {/* Buttons and sensors on the device */}
            <Card title="Buttons and other sensors">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={`${button} text-white hover:opacity-90`}
                  style={{ background: fire ? INK : STATUS_STYLE.FIRE.bg, borderColor: 'transparent' }}
                  onClick={() => control({ action: 'hazard', hazard: fire ? 'flood' : 'fire' })}
                >
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  {fire ? 'Clear the fire report' : 'Report fire'}
                </button>
                <button type="button" className={button} style={{ borderColor: LINE }} onClick={() => sendReading(cm, { button: true })}>
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  Press help button
                </button>
                <button type="button" className={button} style={{ borderColor: LINE }} onClick={() => sendReading(cm, { pir: true })}>
                  <PersonStanding className="h-4 w-4" aria-hidden="true" />
                  Someone walks up
                </button>
                <button
                  type="button"
                  className={button}
                  style={{ borderColor: LINE }}
                  aria-pressed={dark}
                  onClick={() => {
                    setDark((v) => !v);
                    control({ action: 'power', out: !dark });
                  }}
                >
                  <ZapOff className="h-4 w-4" aria-hidden="true" />
                  {dark ? 'Restore power' : 'Cut the power'}
                </button>
              </div>

              <p className="mt-4 text-xs font-semibold uppercase tracking-widest" style={{ color: MUTED }}>
                Language pads
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {PADS.map((pad, index) => (
                  <button
                    key={pad.lang}
                    type="button"
                    className={button}
                    style={{
                      borderColor: data.lang === pad.lang ? INK : LINE,
                      boxShadow: data.lang === pad.lang ? `inset 0 0 0 1px ${INK}` : 'none',
                    }}
                    aria-pressed={data.lang === pad.lang}
                    onClick={() => sendReading(cm, { touch: index })}
                  >
                    {pad.label}
                  </button>
                ))}
              </div>

              <button type="button" className={`${button} mt-5`} style={{ borderColor: LINE }} onClick={() => { setAuto(false); setPour(false); setCm(0); setDark(false); control({ action: 'reset' }); }}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset this kiosk to calm
              </button>
            </Card>

            {/* Areas */}
            <Card title={`Areas in ${data.site.districtName}`}>
              <ul className="flex flex-col gap-2">
                {data.areas.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      {a.name}
                      {a.home ? <span style={{ color: MUTED }}> (this kiosk)</span> : null}
                    </span>
                    <button
                      type="button"
                      onClick={() => control({ action: 'area', area: a.id, level: NEXT_LEVEL[a.level] })}
                      disabled={a.home}
                      title={a.home ? 'Follows this kiosk’s sensor' : 'Change this area’s level by hand'}
                      className="rounded-full disabled:cursor-default"
                    >
                      <LevelBadge status={a.level} size="sm" />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs" style={{ color: MUTED }}>
                Tap another area’s level to flood it by hand. A route through an area at EVACUATE is
                cut, and the kiosk picks the next reachable centre.
              </p>
            </Card>

            {/* Stored readings */}
            <Card title="Stored readings">
              <Trend readings={readings} watchCm={data.config.watchCm} evacuateCm={data.config.evacuateCm} maxCm={maxCm} />
              <p className="mt-2 text-xs" style={{ color: MUTED }}>
                {readings.length === 0
                  ? 'No readings stored for this kiosk yet.'
                  : `Latest ${readings.length} readings, newest ${ago(readings[readings.length - 1].t, now)}. They are kept in the database and survive a restart.`}
              </p>
            </Card>

            {/* Record */}
            <Card title="Record" className="md:col-span-2">
              {data.history.length === 0 ? (
                <p className="text-sm" style={{ color: MUTED }}>Nothing has happened at this kiosk yet.</p>
              ) : (
                <ol className="flex flex-col gap-1.5 text-sm">
                  {data.history.slice(0, 12).map((h) => (
                    <li key={`${h.t}-${h.text}`} className="flex gap-3">
                      <time className="w-20 shrink-0 tabular-nums" style={{ color: MUTED }}>
                        {new Date(h.t).toLocaleTimeString()}
                      </time>
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        )}
      </div>
    </Shell>
  );
}

/** Water height over the stored readings, with the two threshold lines. */
function Trend({
  readings,
  watchCm,
  evacuateCm,
  maxCm,
}: {
  readings: StoredReading[];
  watchCm: number;
  evacuateCm: number;
  maxCm: number;
}) {
  const W = 320;
  const H = 96;
  const top = Math.max(maxCm, evacuateCm + 2);
  const y = (cm: number) => H - (Math.min(top, Math.max(0, cm)) / top) * H;
  const points = readings
    .filter((r) => r.waterCm !== null)
    .map((r, i, all) => `${all.length > 1 ? (i / (all.length - 1)) * W : W / 2},${y(r.waterCm as number)}`)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" role="img" aria-label="Water height over recent readings">
      <rect x={0} y={0} width={W} height={H} fill="#f2f5f3" rx={6} />
      <line x1={0} x2={W} y1={y(watchCm)} y2={y(watchCm)} stroke={STATUS_STYLE.WATCH.bg} strokeDasharray="4 4" />
      <line x1={0} x2={W} y1={y(evacuateCm)} y2={y(evacuateCm)} stroke={STATUS_STYLE.EVACUATE.bg} strokeDasharray="4 4" />
      {points && <polyline points={points} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" />}
    </svg>
  );
}
