'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import { kioskUrl, useDeviceParam } from '@/components/DeviceContext';
import { Header } from '@/components/awas/Shell';
import type { HistoryItem, KioskSnapshot } from '@/lib/flood-state';
import {
  BRAND,
  EMERGENCY_BAG,
  EMERGENCY_NUMBERS,
  FIRE_HEADLINE,
  FLOOD_STEPS,
  FLOOD_STEPS_MS,
  HEADLINE,
  type Level,
} from '@/lib/flood-data';

const display = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700'] });
const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600'] });

// Colours from the team's design mock.
const INK = '#10292e';
const PAPER = '#f1f3f2';
const LEVEL_BG: Record<Level, string> = { SAFE: '#0e7a50', WATCH: '#f2b01e', EVACUATE: '#b3221c' };
const LEVEL_FG: Record<Level, string> = { SAFE: '#ffffff', WATCH: INK, EVACUATE: '#ffffff' };
const RANK: Record<Level, number> = { SAFE: 0, WATCH: 1, EVACUATE: 2 };

type UiLang = 'en' | 'ms';

const T = {
  en: {
    setupTitle: 'Set up alerts for your home',
    setupBlurb: 'Takes 30 seconds. Your details stay on this phone until you ask for help.',
    taman: 'Your taman',
    house: 'House number and street',
    housePh: 'e.g. No. 12, Jalan Aman 3',
    household: 'Who lives with you (for rescuers)',
    householdPh: 'e.g. 3 people, mother cannot walk',
    language: 'Language',
    start: 'Start',
    save: 'Save',
    live: 'Live from kiosk',
    offline: 'Kiosk offline',
    updated: 'Updated',
    flood: 'FLOOD',
    fire: 'FIRE',
    water: 'Water',
    rising: 'rising',
    steady: 'steady',
    reported: 'Reported by the kiosk in',
    eta: (m: number) => `At this rate, evacuate in about ${m} min`,
    whatToDo: 'WHAT TO DO',
    whereToGo: 'WHERE TO GO',
    assembly: 'ASSEMBLY POINT',
    cutOff: 'ALL ROUTES CUT OFF. GO UPSTAIRS AND CALL 999.',
    share: 'Share on WhatsApp',
    call999: 'Call 999',
    bag: 'EMERGENCY BAG',
    bagHint: 'Tick as you pack',
    safe: "I'm safe",
    help: 'I need help',
    sentSafe: 'Marked safe. Thank you.',
    sentHelp: 'Help request sent. The village contact has been called.',
    nearby: 'NEARBY TAMANS',
    you: '(you)',
    timeline: 'ALERT HISTORY',
    noAlerts: 'No alerts yet. The kiosk is watching.',
    contact: 'Village contact',
    enableAlerts: 'Turn on sound alerts',
    alertsOn: 'Sound alerts on',
    sample: 'Sample data for the hackathon demo',
    addHome: 'Add to Home Screen for one-tap access',
  },
  ms: {
    setupTitle: 'Sediakan amaran untuk rumah anda',
    setupBlurb: 'Hanya 30 saat. Maklumat anda kekal di telefon ini sehingga anda minta bantuan.',
    taman: 'Taman anda',
    house: 'Nombor rumah dan jalan',
    housePh: 'cth. No. 12, Jalan Aman 3',
    household: 'Siapa tinggal bersama anda (untuk penyelamat)',
    householdPh: 'cth. 3 orang, ibu tidak boleh berjalan',
    language: 'Bahasa',
    start: 'Mula',
    save: 'Simpan',
    live: 'Langsung dari kiosk',
    offline: 'Kiosk luar talian',
    updated: 'Dikemas kini',
    flood: 'BANJIR',
    fire: 'KEBAKARAN',
    water: 'Air',
    rising: 'naik',
    steady: 'stabil',
    reported: 'Dilaporkan oleh kiosk di',
    eta: (m: number) => `Pada kadar ini, pindah dalam kira-kira ${m} minit`,
    whatToDo: 'APA PERLU BUAT',
    whereToGo: 'KE MANA PERLU PERGI',
    assembly: 'TEMPAT BERKUMPUL',
    cutOff: 'SEMUA LALUAN TERPUTUS. NAIK KE ATAS DAN HUBUNGI 999.',
    share: 'Kongsi di WhatsApp',
    call999: 'Hubungi 999',
    bag: 'BEG KECEMASAN',
    bagHint: 'Tanda sambil mengemas',
    safe: 'Saya selamat',
    help: 'Saya perlukan bantuan',
    sentSafe: 'Ditanda selamat. Terima kasih.',
    sentHelp: 'Permintaan bantuan dihantar. Ketua kampung telah dihubungi.',
    nearby: 'TAMAN BERDEKATAN',
    you: '(anda)',
    timeline: 'SEJARAH AMARAN',
    noAlerts: 'Tiada amaran lagi. Kiosk sedang memantau.',
    contact: 'Ketua kampung',
    enableAlerts: 'Hidupkan amaran bunyi',
    alertsOn: 'Amaran bunyi hidup',
    sample: 'Data contoh untuk demo hackathon',
    addHome: 'Tambah ke Skrin Utama untuk akses satu ketukan',
  },
};

const STORE_KEY = 'awas-resident-v2';

interface Profile {
  areaId: string;
  house: string;
  household: string;
  lang: UiLang;
  bag: string[];
  done: boolean;
}

const DEFAULT_PROFILE: Profile = { areaId: 'seri-aman', house: '', household: '', lang: 'ms', bag: [], done: false };

function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return { ...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<Profile>) };
  } catch {}
  return DEFAULT_PROFILE;
}

function saveProfile(p: Profile) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(p));
  } catch {}
}

/** Beep + vibrate. Browsers only allow sound after one tap. */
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

async function send(deviceId: string, body: Record<string, unknown>) {
  await fetch(kioskUrl(deviceId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {});
}

function Section({ title, children, tone = 'light' }: { title: string; children: React.ReactNode; tone?: 'light' | 'green' | 'dark' }) {
  const bg = tone === 'green' ? '#0e7a50' : tone === 'dark' ? INK : '#ffffff';
  const fg = tone === 'light' ? INK : '#ffffff';
  return (
    <section className="rounded-2xl p-5" style={{ background: bg, color: fg }}>
      <h2 className={`${display.className} text-xs font-semibold tracking-[0.22em] ${tone === 'light' ? 'text-neutral-500' : 'opacity-80'}`}>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function ResidentPage() {
  const deviceId = useDeviceParam();
  const post = useCallback((body: Record<string, unknown>) => send(deviceId, body), [deviceId]);
  const [snap, setSnap] = useState<KioskSnapshot | null>(null);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [armed, setArmed] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const lastFetch = useRef(0);
  const lastLevel = useRef<Level | null>(null);
  const alarm = useAlarm();

  useEffect(() => {
    const p = loadProfile();
    // "#demo" skips the setup screen with sample details (for screenshots and judging).
    if (typeof window !== 'undefined' && window.location.hash === '#demo' && !p.done) {
      setProfile({ ...p, house: 'No. 12, Jalan Aman 3', household: '3 people, mother cannot walk', done: true });
    } else {
      setProfile(p);
    }
    setLoaded(true);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(kioskUrl(deviceId), { cache: 'no-store' });
      if (!res.ok) return;
      setSnap(await res.json());
      lastFetch.current = Date.now();
    } catch {}
  }, [deviceId]);

  useEffect(() => {
    refresh();
    const id = setInterval(() => { refresh(); setTick((n) => n + 1); }, 1500);
    return () => clearInterval(id);
  }, [refresh]);

  const t = T[profile.lang];
  const myArea = snap?.areas.find((a) => a.id === profile.areaId) ?? snap?.areas[0];
  const level: Level = myArea?.level ?? 'SAFE';
  const home = !!myArea?.home;
  const fire = snap?.hazard === 'fire' && home;

  // Ring when my taman's level rises or a fire is reported.
  useEffect(() => {
    if (!myArea) return;
    const prev = lastLevel.current;
    const effective: Level = fire ? 'EVACUATE' : level;
    lastLevel.current = effective;
    if (armed && prev && RANK[effective] > RANK[prev]) alarm.ring(effective === 'EVACUATE' ? 8 : 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, fire, myArea?.id, armed]);

  const update = (patch: Partial<Profile>) => {
    const next = { ...profile, ...patch };
    setProfile(next);
    saveProfile(next);
  };

  const report = async (kind: 'safe' | 'help') => {
    const who = `${profile.house || 'House not set'}, ${myArea?.name ?? ''}`;
    const text =
      kind === 'help'
        ? `HELP needed: ${who}. ${profile.household || 'No household details given.'}`
        : `Checked in safe: ${who}.`;
    await post({ action: 'note', text });
    if (kind === 'help') await post({ action: 'call' });
    setSent(kind === 'help' ? t.sentHelp : t.sentSafe);
    setTimeout(() => setSent(null), 6000);
  };

  if (!loaded) return null;

  const headline = fire ? FIRE_HEADLINE : HEADLINE[level];
  const steps = fire
    ? ((profile.lang === 'ms' ? snap?.fire.stepsMs : snap?.fire.steps) ?? []).slice(0, 4)
    : (profile.lang === 'ms' ? FLOOD_STEPS_MS : FLOOD_STEPS)[level];
  const bg = fire ? '#c2410c' : LEVEL_BG[level];
  const fg = fire ? '#ffffff' : LEVEL_FG[level];
  const eta = home && snap?.etaMin != null ? Math.max(1, Math.round(snap.etaMin)) : null;
  const rising = home && snap?.risePerMin != null && snap.risePerMin > 0.3;
  // Seconds since we last heard from the server (not since the level last changed).
  const updatedAgo = lastFetch.current ? Math.max(0, Math.round((Date.now() - lastFetch.current) / 1000)) : null;
  const online = !!snap && updatedAgo !== null && updatedAgo < 10;
  void tick;

  const shareText = encodeURIComponent(
    fire
      ? `${BRAND}: FIRE at ${snap?.fire.building ?? ''}. Use the stairs, not the lift. Assemble at ${snap?.fire.assembly ?? ''}.`
      : `${BRAND} ${t.flood} ${level} in ${myArea?.name ?? ''}${snap?.waterCm != null && home ? `, water ${snap.waterCm} cm` : ''}.` +
        (snap?.centre && level !== 'SAFE' ? ` Go to ${snap.centre.name} via ${snap.centre.route}.` : '') +
        ` ${typeof window !== 'undefined' ? window.location.href : ''}`,
  );

  const needsSetup = editing || !profile.done;

  return (
    <>
    <Header title="Resident app" />
    <main className={`${body.className} min-h-dvh w-full overflow-x-hidden px-4 pb-10 pt-4`} style={{ background: PAPER, color: INK }}>
      <div className="mx-auto flex w-full max-w-md min-w-0 flex-col gap-4">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 flex-col justify-center gap-1 rounded-lg px-2" style={{ background: INK }}>
              <span className="h-1 rounded bg-[#2fb37a]" />
              <span className="h-1 rounded bg-[#f2b01e]" />
              <span className="h-1 rounded bg-[#e5533f]" />
            </span>
            <div className="leading-tight">
              <div className={`${display.className} text-2xl font-bold tracking-wide`}>{BRAND}</div>
              {!needsSetup && (
                <div className="flex items-center gap-1.5 text-xs text-neutral-600">
                  <span className={`inline-block h-2 w-2 rounded-full ${online ? 'bg-[#2fb37a]' : 'bg-neutral-400'}`} />
                  {online ? `${t.live} · ${t.updated} ${updatedAgo}s` : t.offline}
                </div>
              )}
            </div>
          </div>
          {!needsSetup && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => update({ lang: profile.lang === 'ms' ? 'en' : 'ms' })}
                className="rounded-full border px-3 py-1 text-xs font-semibold"
                style={{ borderColor: INK }}
              >
                {profile.lang === 'ms' ? 'EN' : 'BM'}
              </button>
              <button type="button" onClick={() => setEditing(true)} className="max-w-[9rem] truncate text-sm underline underline-offset-4" aria-label="Settings">
                {myArea?.name ?? t.taman}
              </button>
            </div>
          )}
        </header>

        {/* First-run setup */}
        {needsSetup && (
          <section className="flex flex-col gap-4 rounded-3xl bg-white p-5">
            <div>
              <h1 className={`${display.className} text-3xl font-bold leading-tight`}>{t.setupTitle}</h1>
              <p className="mt-1 text-sm text-neutral-600">{t.setupBlurb}</p>
            </div>
            <div className="flex gap-2">
              {(['ms', 'en'] as UiLang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setProfile({ ...profile, lang: l })}
                  className="flex-1 rounded-xl border-2 py-2 font-semibold"
                  style={{ borderColor: INK, background: profile.lang === l ? INK : 'transparent', color: profile.lang === l ? '#fff' : INK }}
                >
                  {l === 'ms' ? 'Bahasa Melayu' : 'English'}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {t.taman}
              <select
                value={profile.areaId}
                onChange={(e) => setProfile({ ...profile, areaId: e.target.value })}
                className="rounded-xl border border-neutral-300 bg-white p-3 text-base"
              >
                {(snap?.areas ?? [{ id: 'seri-aman', name: 'Taman Seri Aman' }]).map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {t.house}
              <input
                value={profile.house}
                onChange={(e) => setProfile({ ...profile, house: e.target.value })}
                placeholder={t.housePh}
                className="rounded-xl border border-neutral-300 p-3 text-base"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {t.household}
              <input
                value={profile.household}
                onChange={(e) => setProfile({ ...profile, household: e.target.value })}
                placeholder={t.householdPh}
                className="rounded-xl border border-neutral-300 p-3 text-base"
              />
            </label>
            <button
              type="button"
              onClick={() => { alarm.arm(); setArmed(true); update({ ...profile, done: true }); setEditing(false); }}
              className={`${display.className} rounded-2xl py-4 text-2xl font-bold text-white`}
              style={{ background: INK }}
            >
              {profile.done ? t.save : t.start}
            </button>
          </section>
        )}

        {!needsSetup && (
          <>
            {!armed && (
              <button
                type="button"
                onClick={() => { alarm.arm(); setArmed(true); }}
                className="rounded-2xl py-3 font-semibold text-white"
                style={{ background: INK }}
              >
                🔔 {t.enableAlerts}
              </button>
            )}

            {/* Status */}
            <section className={`rounded-3xl p-6 ${level === 'EVACUATE' || fire ? 'animate-pulse' : ''}`} style={{ background: bg, color: fg }}>
              <div className={`${display.className} flex justify-between text-sm font-semibold tracking-[0.2em]`}>
                <span>{fire ? t.fire : t.flood}</span>
                <span>{fire ? 'EVACUATE' : level}</span>
              </div>
              <h1 className={`${display.className} mt-4 text-6xl font-bold leading-[0.9]`}>
                {profile.lang === 'ms' ? headline.ms : headline.en}
              </h1>
              <p className={`${display.className} mt-1 text-2xl font-semibold opacity-90`}>
                {profile.lang === 'ms' ? headline.en : headline.ms}
              </p>
              {!fire && (
                <p className="mt-3 text-lg font-semibold">
                  {home && snap?.waterCm != null
                    ? `${t.water} ${snap.waterCm} cm, ${rising ? t.rising : t.steady}`
                    : `${t.reported} ${myArea?.name ?? ''}`}
                </p>
              )}
              {eta !== null && level !== 'EVACUATE' && !fire && (
                <p className="mt-2 inline-block rounded-lg bg-black/20 px-3 py-1 font-semibold">{t.eta(eta)}</p>
              )}
            </section>

            {/* What to do */}
            <Section title={t.whatToDo}>
              <ol className="flex flex-col gap-3">
                {steps.map((s, i) => (
                  <li key={s} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: INK }}>
                      {i + 1}
                    </span>
                    <span className="pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
            </Section>

            {/* Where to go */}
            <Section title={fire ? t.assembly : t.whereToGo} tone="green">
              {fire ? (
                <>
                  <p className={`${display.className} text-3xl font-bold uppercase leading-tight`}>→ {snap?.fire.assembly}</p>
                  <p className="mt-1 text-sm opacity-90">{snap?.fire.exits}</p>
                </>
              ) : snap?.centre ? (
                <>
                  <p className={`${display.className} text-3xl font-bold uppercase leading-tight`}>→ {snap.centre.name}</p>
                  <p className="mt-1 text-sm opacity-90">{snap.centre.distanceKm} km · {snap.centre.route}.</p>
                </>
              ) : (
                <p className={`${display.className} text-2xl font-bold`}>{t.cutOff}</p>
              )}
              <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                <a
                  href={`https://wa.me/?text=${shareText}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-white/15 py-3 text-center text-sm font-semibold"
                >
                  {t.share}
                </a>
                <a href="tel:999" className="rounded-xl bg-white py-3 text-center text-sm font-semibold" style={{ color: '#0e7a50' }}>
                  {t.call999}
                </a>
              </div>
            </Section>

            {/* Emergency bag */}
            {level !== 'SAFE' && !fire && (
              <Section title={`${t.bag} · ${t.bagHint}`}>
                <ul className="flex flex-col gap-2">
                  {EMERGENCY_BAG.map((item) => {
                    const key = item.en;
                    const checked = profile.bag.includes(key);
                    return (
                      <li key={key}>
                        <label className="flex cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => update({ bag: checked ? profile.bag.filter((b) => b !== key) : [...profile.bag, key] })}
                            className="h-5 w-5 accent-[#0e7a50]"
                          />
                          <span className={checked ? 'line-through opacity-50' : ''}>{item[profile.lang]}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            )}

            {/* Report */}
            <section className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
              <button type="button" onClick={() => report('safe')} className={`${display.className} rounded-2xl bg-white px-2 py-4 text-xl font-bold leading-tight`} style={{ border: `2px solid ${INK}` }}>
                ✓ {t.safe}
              </button>
              <button type="button" onClick={() => report('help')} className={`${display.className} rounded-2xl px-2 py-4 text-xl font-bold leading-tight text-white`} style={{ background: '#b3221c' }}>
                ! {t.help}
              </button>
            </section>
            {sent && <p className="rounded-xl bg-white p-3 text-center text-sm font-medium">{sent}</p>}

            {/* Nearby */}
            <Section title={t.nearby}>
              <ul className="flex flex-col gap-2">
                {snap?.areas.map((a) => (
                  <li key={a.id} className="flex items-center justify-between">
                    <span className={a.id === profile.areaId ? 'font-semibold' : ''}>
                      {a.name} {a.id === profile.areaId ? t.you : ''}
                    </span>
                    <span className="rounded-full px-3 py-0.5 text-xs font-bold tracking-wider" style={{ background: LEVEL_BG[a.level], color: LEVEL_FG[a.level] }}>
                      {a.level}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>

            {/* Timeline */}
            <Section title={t.timeline}>
              {snap?.history?.length ? (
                <ol className="flex flex-col gap-2">
                  {(snap.history ?? []).slice(0, 8).map((h: HistoryItem) => (
                    <li key={h.t} className="flex gap-3 text-sm">
                      <span className="w-14 shrink-0 tabular-nums text-neutral-500">
                        {new Date(h.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span>{h.text}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-neutral-500">{t.noAlerts}</p>
              )}
            </Section>

            <Section title={t.contact} tone="dark">
              <p className="font-semibold">{snap?.contact.name}</p>
              <p className="text-sm opacity-80">{snap?.contact.phone}</p>
              <p className="mt-2 text-xs opacity-70">{EMERGENCY_NUMBERS}</p>
            </Section>

            <p className="text-center text-xs text-neutral-500">
              {t.addHome} · {t.sample}
            </p>
          </>
        )}
      </div>
    </main>
    </>
  );
}
