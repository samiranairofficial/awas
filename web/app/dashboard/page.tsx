'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellOff, BellRing, CircleCheck, Eye, PhoneForwarded, ShieldAlert, TriangleAlert, WifiOff } from 'lucide-react';
import { HandoverSheet } from '@/components/awas/HandoverSheet';
import { KioskSearch } from '@/components/awas/KioskSearch';
import { LevelBadge } from '@/components/awas/LevelBadge';
import type { MapArea, MapSite } from '@/components/awas/LiveMap';
import { Card, Shell } from '@/components/awas/Shell';
import { ago, sensorLine, waterLine } from '@/components/awas/format';
import { display, INK, LINE, MUTED, STATUS_STYLE, statusOf, type Status } from '@/components/awas/theme';
import { useLive } from '@/hooks/use-live';
import type { Hazard, Level } from '@/lib/flood-data';
import type { DeviceSummary, Flag } from '@/lib/types';

// The map needs the browser, so it loads after the page.
const LiveMap = dynamic(() => import('@/components/awas/LiveMap'), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm">Loading the map…</div>,
});

interface AreaReply {
  id: string;
  name: string;
  lat: number;
  lng: number;
  level: Level;
  hazard: Hazard;
  warning: { hazard: Hazard } | null;
}
interface DevicesReply {
  devices: DeviceSummary[];
  areas: AreaReply[];
}
interface FlagsReply {
  flags: Flag[];
  closed: Flag[];
}
interface EventsReply {
  events: { id: number; t: number; kind: string; text: string; siteName: string | null }[];
}

const RANK: Record<Status, number> = { FIRE: 0, EVACUATE: 1, WATCH: 2, SAFE: 3 };

const button =
  'inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold disabled:opacity-50';

function reasonLine(flag: Flag): string {
  if (flag.reason === 'fire') return 'Fire reported';
  if (flag.reason === 'help') return 'Help button pressed';
  return flag.state === 'CAUTION' ? 'Water at the watch line' : 'Water at the evacuate line';
}

/** Short tones made in the browser, so there are no sound files to load. */
function useSounds() {
  const ctx = useRef<AudioContext | null>(null);
  const [on, setOn] = useState(false);
  const beep = useCallback((freq: number, at: number, length: number, volume: number) => {
    const c = ctx.current;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = freq;
    g.gain.value = volume;
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + at);
    o.stop(c.currentTime + at + length);
  }, []);
  return {
    on,
    // Browsers only allow sound after a click, so the operator turns it on once.
    toggle: () => {
      if (!on && !ctx.current) ctx.current = new AudioContext();
      if (!on) ctx.current?.resume();
      setOn(!on);
    },
    chime: useCallback(() => beep(660, 0, 0.18, 0.08), [beep]),
    alarm: useCallback(() => {
      for (let i = 0; i < 3; i++) beep(940, i * 0.32, 0.22, 0.2);
    }, [beep]),
  };
}

export default function DashboardPage() {
  const devices = useLive<DevicesReply>('/api/devices', 2000);
  const flags = useLive<FlagsReply>('/api/flags', 2000);
  const events = useLive<EventsReply>('/api/events?limit=25', 3000);
  const [selected, setSelected] = useState<string | null>(null);
  /** The area a flag's "Show on map" last asked for: the map frames it and the list puts its kiosks first. */
  const [frame, setFrame] = useState<{ areaId: string | null; tick: number }>({ areaId: null, tick: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  /** The flag whose handover sheet is open. */
  const [sheet, setSheet] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const sounds = useSounds();

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const open = useMemo(() => flags.data?.flags ?? [], [flags.data]);
  const alerts = open.filter((f) => f.state === 'UNVERIFIED');
  const warnings = open.filter((f) => f.state === 'WARNING');
  const cautions = open.filter((f) => f.state === 'CAUTION');

  // A sound for anything new: a chime for a caution, an alarm for an alert.
  const seen = useRef<Map<string, string> | null>(null);
  const { on: soundOn, chime, alarm } = sounds;
  useEffect(() => {
    if (!flags.data) return;
    const next = new Map(open.map((f) => [f.id, f.state]));
    if (seen.current && soundOn) {
      for (const f of open) {
        if (seen.current.get(f.id) === f.state) continue;
        if (f.state === 'UNVERIFIED') alarm();
        else if (f.state === 'CAUTION') chime();
      }
    }
    seen.current = next;
  }, [flags.data, open, soundOn, chime, alarm]);

  const { refresh: refreshFlags } = flags;
  const { refresh: refreshDevices } = devices;
  const { refresh: refreshEvents } = events;
  const act = async (flag: Flag, action: 'verify' | 'dismiss' | 'dispatch' | 'clear', note?: string) => {
    setBusy(flag.id);
    try {
      const res = await fetch(`/api/flags/${encodeURIComponent(flag.id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(note === undefined ? { action } : { action, note }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? 'That did not go through.');
      }
      setNotice(null);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'That did not go through.');
    } finally {
      setBusy(null);
      refreshFlags();
      refreshDevices();
      refreshEvents();
    }
  };

  /** Choose a site from the list or the map. The area stays in view while the choice is inside it. */
  const pick = (siteId: string) => {
    setSelected(siteId);
    const areaId = devices.data?.devices.find((d) => d.site.id === siteId)?.site.areaId;
    setFrame((f) => (f.areaId === null || f.areaId === areaId ? f : { areaId: null, tick: f.tick }));
  };
  /** From a flag: choose its site, show its whole area on the map and put the area's kiosks first in the list. */
  const showOnMap = (siteId: string, areaId: string) => {
    setSelected(siteId);
    setFrame((f) => ({ areaId, tick: f.tick + 1 }));
  };
  // Once the list has been put in its new order, bring the chosen kiosk's card into view.
  const scrolledFor = useRef(0);
  useEffect(() => {
    if (frame.tick === scrolledFor.current || !selected) return;
    scrolledFor.current = frame.tick;
    document
      .querySelector(`[data-site-card="${CSS.escape(selected)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [frame.tick, selected]);

  const flagBySite = useMemo(() => new Map(open.map((f) => [f.siteId, f])), [open]);

  // One dot per site on the map. A site is as bad as its worst kiosk.
  const sites = useMemo<MapSite[]>(() => {
    const bySite = new Map<string, MapSite>();
    for (const d of devices.data?.devices ?? []) {
      const status = statusOf(d.hazard, d.level);
      const current = bySite.get(d.site.id);
      if (current && RANK[current.status] <= RANK[status]) continue;
      bySite.set(d.site.id, {
        id: d.site.id,
        name: d.site.name,
        lat: d.site.lat,
        lng: d.site.lng,
        areaId: d.site.areaId,
        status,
        alert: flagBySite.get(d.site.id)?.state === 'UNVERIFIED',
      });
    }
    return [...bySite.values()];
  }, [devices.data, flagBySite]);

  const areas = useMemo<MapArea[]>(
    () =>
      (devices.data?.areas ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        lat: a.lat,
        lng: a.lng,
        status: a.warning?.hazard === 'fire' || a.hazard === 'fire' ? 'FIRE' : a.level,
        warning: a.warning !== null,
      })),
    [devices.data],
  );

  // Kiosks most in need of attention first.
  const ordered = useMemo(
    () =>
      [...(devices.data?.devices ?? [])].sort(
        (a, b) =>
          RANK[statusOf(a.hazard, a.level)] - RANK[statusOf(b.hazard, b.level)] ||
          a.site.name.localeCompare(b.site.name),
      ),
    [devices.data],
  );

  // After "Show on map", the kiosks in that area come first, under the area's name.
  const inArea = frame.areaId ? ordered.filter((d) => d.site.areaId === frame.areaId) : [];
  const listed = inArea.length > 0 ? [...inArea, ...ordered.filter((d) => d.site.areaId !== frame.areaId)] : ordered;
  const groupHeading = 'flex items-center justify-between gap-2 px-1 pt-1 text-xs font-semibold uppercase tracking-widest';

  const allCalm = open.length === 0;
  // The sheet closes by itself if its warning is resolved from somewhere else.
  const sheetFlag = sheet ? warnings.find((f) => f.id === sheet) : undefined;

  return (
    <Shell title="Operator dashboard">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm" style={{ color: MUTED }}>
          {devices.data
            ? `Watching ${devices.data.devices.length} kiosks in ${devices.data.areas.length} areas. Updates every 2 seconds.`
            : 'Connecting…'}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <KioskSearch devices={ordered} onPick={(d) => pick(d.site.id)} />
          <button
            type="button"
            onClick={sounds.toggle}
            aria-pressed={sounds.on}
            className={`${button} border`}
            style={{ borderColor: LINE, background: sounds.on ? INK : '#fff', color: sounds.on ? '#fff' : INK }}
          >
            {sounds.on ? <BellRing className="h-4 w-4" aria-hidden="true" /> : <BellOff className="h-4 w-4" aria-hidden="true" />}
            {sounds.on ? 'Sound is on' : 'Turn on sound'}
          </button>
        </div>
      </div>

      {(devices.offline || flags.offline || notice) && (
        <p role="alert" className="mb-4 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white" style={{ background: INK }}>
          <WifiOff className="h-4 w-4" aria-hidden="true" />
          {notice ?? 'Lost contact with the server. Showing the last known state.'}
        </p>
      )}

      {/* What needs a person, most urgent first */}
      <section aria-label="Flags" aria-live="polite" className="mb-4 flex flex-col gap-3">
        {alerts.map((f) => {
          const status: Status = f.hazard === 'fire' ? 'FIRE' : 'EVACUATE';
          return (
            <div
              key={f.id}
              className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[18px] p-4 text-white shadow-lg"
              style={{ background: STATUS_STYLE[status].bg }}
            >
              <ShieldAlert className="h-9 w-9 shrink-0 animate-pulse" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-widest opacity-90">
                  Unverified alert · {ago(f.updatedAt, now)}
                </p>
                <p className={`${display.className} text-2xl font-bold leading-tight`}>
                  {reasonLine(f)} at {f.siteName}
                </p>
                <p className="text-sm opacity-95">
                  {f.areaName}, {f.districtName}. Check the kiosk, then verify to warn the whole area, or dismiss a false alarm.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${button} border border-white/70`} onClick={() => showOnMap(f.siteId, f.areaId)}>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Show on map
                </button>
                <button type="button" disabled={busy === f.id} className={`${button} border border-white/70`} onClick={() => act(f, 'dismiss')}>
                  Dismiss
                </button>
                <button type="button" disabled={busy === f.id} className={`${button} bg-white`} style={{ color: STATUS_STYLE[status].bg }} onClick={() => act(f, 'verify')}>
                  <CircleCheck className="h-4 w-4" aria-hidden="true" />
                  Verify and warn area
                </button>
              </div>
            </div>
          );
        })}

        {warnings.map((f) => (
          <div key={f.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[18px] p-4 text-white" style={{ background: INK }}>
            <TriangleAlert className="h-7 w-7 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-widest opacity-80">
                Warning live · verified {ago(f.verifiedAt ?? f.updatedAt, now)}
              </p>
              <p className={`${display.className} text-xl font-bold leading-tight`}>
                {f.hazard === 'fire' ? 'Fire' : 'Flood'} warning for {f.areaName}
              </p>
              <p className="text-sm opacity-90">
                Kiosks in the area have been told to speak the warning. From {f.siteName}.
                {f.dispatchedAt
                  ? ` Passed to dispatch at ${new Date(f.dispatchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${button} border border-white/70`} onClick={() => showOnMap(f.siteId, f.areaId)}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                Show on map
              </button>
              {f.dispatchedAt ? (
                <>
                  <button type="button" className={`${button} border border-white/70`} onClick={() => setSheet(f.id)}>
                    View handover
                  </button>
                  <button type="button" disabled={busy === f.id} className={`${button} bg-white`} style={{ color: INK }} onClick={() => act(f, 'clear')}>
                    <CircleCheck className="h-4 w-4" aria-hidden="true" />
                    Resolve
                  </button>
                </>
              ) : (
                <>
                  <button type="button" disabled={busy === f.id} className={`${button} border border-white/70`} onClick={() => act(f, 'clear')}>
                    Cancel warning
                  </button>
                  <button type="button" className={`${button} bg-white`} style={{ color: INK }} onClick={() => setSheet(f.id)}>
                    <PhoneForwarded className="h-4 w-4" aria-hidden="true" />
                    Hand to dispatch
                  </button>
                </>
              )}
            </div>
          </div>
        ))}

        {cautions.map((f) => (
          <div
            key={f.id}
            className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[18px] border p-3.5"
            style={{ background: STATUS_STYLE.WATCH.soft, borderColor: STATUS_STYLE.WATCH.bg }}
          >
            <TriangleAlert className="h-6 w-6 shrink-0" style={{ color: '#8a5f00' }} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                Caution: {reasonLine(f).toLowerCase()} at {f.siteName}
              </p>
              <p className="text-xs" style={{ color: MUTED }}>
                {f.areaName}, {f.districtName}. Flagged {ago(f.openedAt, now)}. It clears by itself if the water drops.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${button} border bg-white`} style={{ borderColor: LINE }} onClick={() => showOnMap(f.siteId, f.areaId)}>
                Show on map
              </button>
              <button type="button" disabled={busy === f.id} className={`${button} border bg-white`} style={{ borderColor: LINE }} onClick={() => act(f, 'dismiss')}>
                Stop watching
              </button>
              <button type="button" disabled={busy === f.id} className={`${button} text-white`} style={{ background: INK }} onClick={() => act(f, 'verify')}>
                Warn area now
              </button>
            </div>
          </div>
        ))}

        {flags.data && allCalm && (
          <p className="flex items-center gap-2 rounded-[18px] border bg-white p-3.5 text-sm" style={{ borderColor: LINE }}>
            <CircleCheck className="h-5 w-5" style={{ color: STATUS_STYLE.SAFE.bg }} aria-hidden="true" />
            Nothing is flagged. A caution appears here by itself when any kiosk reaches the watch line.
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label="Map" className="h-[26rem] overflow-hidden rounded-[18px] border bg-white lg:h-[34rem]" style={{ borderColor: LINE }}>
          <LiveMap areas={areas} sites={sites} selectedSiteId={selected} onSelectSite={pick} frameAreaId={frame.areaId} focusTick={frame.tick} />
        </section>

        <Card title="Kiosks, most urgent first" className="self-start">
          {!devices.data ? (
            <p className="text-sm" style={{ color: MUTED }}>{devices.loading ? 'Loading kiosks…' : 'The server is not answering.'}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {inArea.length > 0 && (
                <li className={groupHeading} style={{ color: INK }}>
                  <span>
                    In {inArea[0].site.areaName} · {inArea.length} {inArea.length === 1 ? 'kiosk' : 'kiosks'}
                  </span>
                  <button
                    type="button"
                    className="font-semibold normal-case tracking-normal underline"
                    onClick={() => setFrame((f) => ({ areaId: null, tick: f.tick }))}
                  >
                    Show all
                  </button>
                </li>
              )}
              {listed.map((d, i) => {
                const status = statusOf(d.hazard, d.level);
                const isSelected = selected === d.site.id;
                const flag = flagBySite.get(d.site.id);
                return (
                  <Fragment key={d.id}>
                  {inArea.length > 0 && i === inArea.length && (
                    <li className={`${groupHeading} mt-2`} style={{ color: MUTED }}>
                      Other kiosks
                    </li>
                  )}
                  <li data-site-card={d.site.id}>
                    <div
                      className="rounded-xl border p-3"
                      style={{
                        borderTopColor: isSelected ? INK : LINE,
                        borderRightColor: isSelected ? INK : LINE,
                        borderBottomColor: isSelected ? INK : LINE,
                        borderLeftWidth: 5,
                        borderLeftColor: STATUS_STYLE[status].bg,
                        boxShadow: isSelected ? `inset 0 0 0 1px ${INK}` : 'none',
                      }}
                    >
                      <button type="button" onClick={() => pick(d.site.id)} aria-pressed={isSelected} className="flex w-full items-start justify-between gap-2 text-left">
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold leading-snug">{d.site.name}</span>
                          <span className="block text-xs" style={{ color: MUTED }}>
                            {d.site.areaName}, {d.site.districtName}
                          </span>
                        </span>
                        <LevelBadge status={status} size="sm" />
                      </button>
                      <p className="mt-1.5 text-xs">
                        {status === 'FIRE' ? 'Fire reported. People are being told to leave.' : waterLine(d)}
                        {d.powerOut ? ' Power out, on battery.' : ''}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: MUTED }}>
                        <span>
                          {sensorLine(d, now).text}
                          {flag ? ` · ${flag.state === 'UNVERIFIED' ? 'alert waiting' : flag.state === 'WARNING' ? 'warning live' : 'caution'}` : ''}
                        </span>
                        <Link href={`/kiosk/${encodeURIComponent(d.id)}`} target="_blank" className="font-semibold underline" style={{ color: INK }}>
                          Open kiosk
                        </Link>
                      </p>
                    </div>
                  </li>
                  </Fragment>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Record" className="mt-4">
        {!events.data || events.data.events.length === 0 ? (
          <p className="text-sm" style={{ color: MUTED }}>Nothing has happened yet.</p>
        ) : (
          <ol className="flex flex-col gap-1.5 text-sm">
            {events.data.events.map((e) => (
              <li key={e.id} className="flex gap-3">
                <time className="w-20 shrink-0 tabular-nums" style={{ color: MUTED }}>
                  {new Date(e.t).toLocaleTimeString()}
                </time>
                <span>
                  {e.kind === 'flag' ? <b>{e.text}</b> : e.text}
                  {e.siteName && e.kind !== 'flag' ? <span style={{ color: MUTED }}> · {e.siteName}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      {sheetFlag && (
        <HandoverSheet
          key={sheetFlag.id}
          flag={sheetFlag}
          device={devices.data?.devices.find((d) => d.id === sheetFlag.deviceId)}
          busy={busy === sheetFlag.id}
          onConfirm={(note) => act(sheetFlag, 'dispatch', note)}
          onClose={() => setSheet(null)}
        />
      )}
    </Shell>
  );
}
