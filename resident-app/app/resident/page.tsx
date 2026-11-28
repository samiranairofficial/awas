'use client';

import { useEffect, useRef, useState } from 'react';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import type { KioskSnapshot } from '@/lib/flood-state';
import {
  BRAND,
  FIRE,
  FIRE_HEADLINE,
  FLOOD_STEPS,
  HEADLINE,
  type Level,
} from '@/lib/flood-data';

const display = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700'] });
const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600'] });

// Colours from the team's design mock.
const INK = '#10292e';
const LEVEL_BG: Record<Level, string> = { SAFE: '#0e7a50', WATCH: '#f2b01e', EVACUATE: '#b3221c' };
const LEVEL_FG: Record<Level, string> = { SAFE: '#ffffff', WATCH: INK, EVACUATE: '#ffffff' };
const RANK: Record<Level, number> = { SAFE: 0, WATCH: 1, EVACUATE: 2 };

const STORE_KEY = 'awas-resident';

interface Profile {
  areaId: string;
  house: string;
  household: string;
}

function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as Profile;
  } catch {}
  return { areaId: 'seri-aman', house: '', household: '' };
}

function saveProfile(p: Profile) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(p));
  } catch {}
}

/** Beep + vibrate. Browsers only allow sound after one tap, hence "Turn on alerts". */
function useAlarm() {
  const ctx = useRef<AudioContext | null>(null);
  return {
    arm() {
      ctx.current ??= new AudioContext();
      ctx.current.resume();
    },
    ring(times: number) {
      navigator.vibrate?.([500, 200, 500, 200, 500]);
      const c = ctx.current;
      if (!c) return;
      for (let i = 0; i < times; i++) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.frequency.value = i % 2 ? 700 : 1000;
        g.gain.value = 0.25;
        o.connect(g).connect(c.destination);
        o.start(c.currentTime + i * 0.3);
        o.stop(c.currentTime + i * 0.3 + 0.25);
      }
    },
  };
}

export default function ResidentPage() {
  const [snap, setSnap] = useState<KioskSnapshot | null>(null);
  const [profile, setProfile] = useState<Profile>({ areaId: 'seri-aman', house: '', household: '' });
  const [armed, setArmed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const lastLevel = useRef<Level | null>(null);
  const alarm = useAlarm();

  useEffect(() => {
    const p = loadProfile();
    setProfile(p);
    if (!p.house) setEditing(true);
  }, []);

  useEffect(() => {
    const tick = async () => {
      try {
        const res = await fetch('/api/kiosk', { cache: 'no-store' });
        setSnap(await res.json());
      } catch {}
    };
    tick();
    const id = setInterval(tick, 1500);
    return () => clearInterval(id);
  }, []);

  const myArea = snap?.areas.find((a) => a.id === profile.areaId) ?? snap?.areas[0];
  const level: Level = myArea?.level ?? 'SAFE';
  const fire = snap?.hazard === 'fire' && !!myArea?.home;

  // Alert when my taman's level rises.
  useEffect(() => {
    if (!myArea) return;
    const prev = lastLevel.current;
    lastLevel.current = level;
    if (armed && prev && RANK[level] > RANK[prev]) alarm.ring(level === 'EVACUATE' ? 8 : 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, myArea?.id, armed]);

  const report = async (kind: 'safe' | 'help') => {
    const who = `${profile.house || 'House not set'}, ${myArea?.name ?? ''}`;
    const text =
      kind === 'help'
        ? `HELP needed: ${who}. ${profile.household || 'No household details given.'}`
        : `Checked in safe: ${who}.`;
    await fetch('/api/kiosk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'note', text }),
    }).catch(() => {});
    if (kind === 'help') {
      await fetch('/api/kiosk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'call' }),
      }).catch(() => {});
    }
    setSent(kind === 'help' ? 'Help request sent to the village contact.' : 'Marked safe. Thank you.');
    setTimeout(() => setSent(null), 5000);
  };

  const headline = fire ? FIRE_HEADLINE : HEADLINE[level];
  const steps = fire ? FIRE.steps.slice(0, 4) : FLOOD_STEPS[level];
  const bg = fire ? '#c2410c' : LEVEL_BG[level];
  const fg = fire ? '#ffffff' : LEVEL_FG[level];
  const eta = myArea?.home && snap?.etaMin != null ? Math.max(1, Math.round(snap.etaMin)) : null;
  const rising = myArea?.home && snap?.risePerMin != null && snap.risePerMin > 0.3;

  return (
    <main className={`${body.className} min-h-dvh bg-[#f1f3f2] px-4 pb-10 pt-5`} style={{ color: INK }}>
      <div className="mx-auto flex max-w-md flex-col gap-4">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 flex-col justify-center gap-1 rounded-lg px-2" style={{ background: INK }}>
              <span className="h-1 rounded bg-[#2fb37a]" />
              <span className="h-1 rounded bg-[#f2b01e]" />
              <span className="h-1 rounded bg-[#e5533f]" />
            </span>
            <span className={`${display.className} text-2xl font-bold tracking-wide`}>{BRAND}</span>
          </div>
          <button type="button" onClick={() => setEditing((e) => !e)} className="text-sm underline underline-offset-4">
            {myArea?.name ?? 'Choose area'}
          </button>
        </header>

        {editing && snap && (
          <section className="flex flex-col gap-3 rounded-2xl bg-white p-4">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Your taman
              <select
                value={profile.areaId}
                onChange={(e) => setProfile({ ...profile, areaId: e.target.value })}
                className="rounded-lg border border-neutral-300 bg-white p-2"
              >
                {snap.areas.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              House number and street
              <input
                value={profile.house}
                onChange={(e) => setProfile({ ...profile, house: e.target.value })}
                placeholder="e.g. No. 12, Jalan Aman 3"
                className="rounded-lg border border-neutral-300 p-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Who lives with you (for rescuers)
              <input
                value={profile.household}
                onChange={(e) => setProfile({ ...profile, household: e.target.value })}
                placeholder="e.g. 3 people, mother cannot walk"
                className="rounded-lg border border-neutral-300 p-2"
              />
            </label>
            <button
              type="button"
              onClick={() => { saveProfile(profile); setEditing(false); }}
              className="rounded-xl py-3 font-semibold text-white"
              style={{ background: INK }}
            >
              Save
            </button>
            <p className="text-xs text-neutral-500">Saved only on this phone. Sent only when you press a button below.</p>
          </section>
        )}

        {!armed && (
          <button
            type="button"
            onClick={() => { alarm.arm(); setArmed(true); }}
            className="rounded-2xl py-4 text-lg font-semibold text-white"
            style={{ background: INK }}
          >
            Turn on alerts for {myArea?.name ?? 'my taman'}
          </button>
        )}

        {/* Status */}
        <section className={`rounded-3xl p-6 ${level === 'EVACUATE' || fire ? 'animate-pulse' : ''}`} style={{ background: bg, color: fg }}>
          <div className={`${display.className} flex justify-between text-sm font-semibold tracking-[0.2em]`}>
            <span>{fire ? 'FIRE' : 'FLOOD'}</span>
            <span>{fire ? 'EVACUATE' : level}</span>
          </div>
          <h1 className={`${display.className} mt-4 text-6xl font-bold leading-[0.9]`}>{headline.en}</h1>
          <p className={`${display.className} mt-1 text-2xl font-semibold opacity-90`}>{headline.ms}</p>
          {!fire && (
            <p className="mt-3 text-lg font-semibold">
              {myArea?.home && snap?.waterCm != null
                ? `Water ${snap.waterCm} cm, ${rising ? 'rising' : 'steady'}`
                : `Reported by the ${myArea?.name ?? ''} kiosk`}
            </p>
          )}
          {eta !== null && level !== 'EVACUATE' && (
            <p className="mt-2 inline-block rounded-lg bg-black/20 px-3 py-1 font-semibold">
              At this rate, evacuate in about {eta} min
            </p>
          )}
        </section>

        {/* What to do */}
        <section className="rounded-2xl bg-white p-5">
          <h2 className={`${display.className} text-sm font-semibold tracking-[0.2em] text-neutral-500`}>WHAT TO DO</h2>
          <ol className="mt-3 flex flex-col gap-3">
            {steps.map((s, i) => (
              <li key={s} className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: INK }}>
                  {i + 1}
                </span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Where to go */}
        <section className="rounded-2xl p-5 text-white" style={{ background: '#0e7a50' }}>
          <h2 className={`${display.className} text-sm font-semibold tracking-[0.2em] opacity-80`}>WHERE TO GO</h2>
          {fire ? (
            <>
              <p className={`${display.className} mt-1 text-3xl font-bold`}>ASSEMBLY POINT</p>
              <p className="text-sm opacity-90">{FIRE.assembly}. {FIRE.exits}</p>
            </>
          ) : snap?.centre ? (
            <>
              <p className={`${display.className} mt-1 text-3xl font-bold uppercase leading-tight`}>→ {snap.centre.name}</p>
              <p className="text-sm opacity-90">{snap.centre.distanceKm} km. {snap.centre.route}.</p>
            </>
          ) : (
            <p className={`${display.className} mt-1 text-2xl font-bold`}>ALL ROUTES CUT OFF. GO UPSTAIRS AND CALL 999.</p>
          )}
        </section>

        {/* Report */}
        <section className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => report('safe')} className="rounded-2xl bg-white py-4 font-semibold" style={{ border: `2px solid ${INK}` }}>
            I&apos;m safe
          </button>
          <button type="button" onClick={() => report('help')} className="rounded-2xl py-4 font-semibold text-white" style={{ background: '#b3221c' }}>
            I need help
          </button>
        </section>
        {sent && <p className="text-center text-sm font-medium">{sent}</p>}

        {/* Nearby */}
        <section className="rounded-2xl bg-white p-5">
          <h2 className={`${display.className} text-sm font-semibold tracking-[0.2em] text-neutral-500`}>NEARBY TAMANS</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {snap?.areas.map((a) => (
              <li key={a.id} className="flex items-center justify-between">
                <span>{a.name}{a.id === profile.areaId ? ' (you)' : ''}</span>
                <span className="rounded-full px-3 py-0.5 text-sm font-semibold" style={{ background: LEVEL_BG[a.level], color: LEVEL_FG[a.level] }}>
                  {a.level}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <p className="text-center text-xs text-neutral-500">
          Emergency: 999 · Bomba: 994 · Sample data for the hackathon demo
        </p>
      </div>
    </main>
  );
}
