// In-memory kiosk state. One kiosk per server process, which is all the demo needs.
// Stored on globalThis so Next.js hot reloads in dev do not wipe it.

import {
  AREAS,
  CENTRES,
  LEVELS,
  type Centre,
  type Hazard,
  type Lang,
  type Level,
} from './flood-data';

export interface Reading {
  t: number;
  cm: number;
}

export interface Note {
  t: number;
  text: string;
  urgent: boolean;
}

export interface HistoryItem {
  t: number;
  kind: 'level' | 'hazard' | 'power' | 'route' | 'help';
  text: string;
}

export interface KioskConfig {
  /** Sensor distance (mm) when the container is empty. */
  emptyMm: number;
  /** Water height (cm) at which the level becomes WATCH. */
  watchCm: number;
  /** Water height (cm) at which the level becomes EVACUATE. */
  evacuateCm: number;
  /** Light reading below this counts as dark (power cut). */
  darkBelow: number;
  /** Camera frames: calibration rows (-1 = unset), full height in cm, water threshold. */
  frameEmptyY: number;
  frameFullY: number;
  frameFullCm: number;
  /** 0 = automatic (midway between light and dark rows). */
  frameThreshold: number;
  /** Camera mounting: 0, 90 or 270 degrees. */
  frameRotate: number;
}

export interface LastFrame {
  jpeg: Buffer;
  width: number;
  height: number;
  lineY: number | null;
  cm: number | null;
  /** Threshold actually used (auto or manual). */
  threshold: number;
  t: number;
}

export type KioskEvent =
  | { type: 'level'; from: Level; to: Level }
  | { type: 'hazard'; hazard: Hazard }
  | { type: 'power'; out: boolean }
  | { type: 'presence' }
  | { type: 'language'; lang: Lang }
  | { type: 'route'; centreId: string | null }
  | { type: 'neighbours' }
  | { type: 'call' };

interface KioskState {
  config: KioskConfig;
  hazard: Hazard;
  level: Level;
  waterCm: number | null;
  distanceMm: number | null;
  readings: Reading[];
  pendingLevel: Level | null;
  pendingCount: number;
  neighbours: Record<string, Level>;
  lang: Lang;
  powerOut: boolean;
  darkCount: number;
  lightCount: number;
  lastGreetAt: number;
  lastDeviceAt: number;
  notes: Note[];
  history: HistoryItem[];
  callRequestedAt: number;
  channel: string | null;
  centreId: string | null;
  updatedAt: number;
}

const g = globalThis as unknown as { __kiosk?: KioskState; __kioskFrame?: LastFrame | null };

export function setLastFrame(f: LastFrame | null) {
  g.__kioskFrame = f;
}
export function lastFrame(): LastFrame | null {
  return g.__kioskFrame ?? null;
}

function fresh(): KioskState {
  return {
    config: {
      emptyMm: Number(process.env.FLOOD_EMPTY_MM ?? 200),
      watchCm: Number(process.env.FLOOD_WATCH_CM ?? 6),
      evacuateCm: Number(process.env.FLOOD_EVACUATE_CM ?? 12),
      darkBelow: Number(process.env.FLOOD_DARK_BELOW ?? 10),
      frameEmptyY: -1,
      frameFullY: -1,
      frameFullCm: 15,
      frameThreshold: 0,
      frameRotate: 90,
    },
    hazard: 'flood',
    level: 'SAFE',
    waterCm: null,
    distanceMm: null,
    readings: [],
    pendingLevel: null,
    pendingCount: 0,
    neighbours: Object.fromEntries(
      AREAS.filter((a) => !a.home).map((a) => [a.id, 'SAFE' as Level]),
    ),
    lang: 'ms',
    powerOut: false,
    darkCount: 0,
    lightCount: 0,
    lastGreetAt: 0,
    lastDeviceAt: 0,
    notes: [],
    history: [],
    callRequestedAt: 0,
    channel: null,
    centreId: CENTRES[0].id,
    updatedAt: Date.now(),
  };
}

export function state(): KioskState {
  if (!g.__kiosk) g.__kiosk = fresh();
  const c = g.__kiosk.config as Partial<KioskConfig>;
  if (c.frameEmptyY === undefined) {
    Object.assign(g.__kiosk.config, { frameEmptyY: -1, frameFullY: -1, frameFullCm: 15, frameThreshold: 0 });
  }
  if (c.frameRotate === undefined) Object.assign(g.__kiosk.config, { frameRotate: 90 });
  return g.__kiosk;
}

/** Readings must agree this many times in a row before the level changes (KIOSK_AGREE_COUNT). */
const AGREE_COUNT = Math.max(1, Number(process.env.KIOSK_AGREE_COUNT ?? 2));
const GREET_EVERY_MS = 60_000;
const RATE_WINDOW_MS = 30_000;
/**
 * Demo time compression: a bottle fills in seconds, a real flood rises over
 * minutes or hours. With 60, one real second counts as one flood minute.
 * Set KIOSK_TIME_SCALE=1 for real time.
 */
const TIME_SCALE = Number(process.env.KIOSK_TIME_SCALE ?? 60);

function levelFor(cm: number): Level {
  const { watchCm, evacuateCm } = state().config;
  if (cm >= evacuateCm) return 'EVACUATE';
  if (cm >= watchCm) return 'WATCH';
  return 'SAFE';
}

export function homeLevel(): Level {
  return state().level;
}

export function areaLevel(areaId: string): Level {
  const area = AREAS.find((a) => a.id === areaId);
  if (area?.home) return state().level;
  return state().neighbours[areaId] ?? 'SAFE';
}

/** Nearest centre whose route does not pass through an area at EVACUATE. */
export function nearestCentre(): Centre | null {
  return (
    CENTRES.find((c) => c.via.every((id) => areaLevel(id) !== 'EVACUATE')) ??
    null
  );
}

/** Water rise in cm per minute over the last 30 s, or null without enough data. */
export function riseRate(): number | null {
  const now = Date.now();
  const recent = state().readings.filter((r) => now - r.t <= RATE_WINDOW_MS);
  if (recent.length < 3) return null;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const minutes = ((last.t - first.t) / 60_000) * TIME_SCALE;
  if (minutes <= 0) return null;
  return (last.cm - first.cm) / minutes;
}

/** Minutes until EVACUATE at the current rate, or null if not rising. */
export function etaMinutes(): number | null {
  const s = state();
  const rate = riseRate();
  if (rate === null || rate < 0.3 || s.waterCm === null) return null;
  if (s.level === 'EVACUATE') return null;
  return Math.max(0, (s.config.evacuateCm - s.waterCm) / rate);
}

function record(kind: HistoryItem['kind'], text: string) {
  const s = state();
  s.history = [{ t: Date.now(), kind, text }, ...(s.history ?? [])].slice(0, 40);
}

function touch(events: KioskEvent[]): KioskEvent[] {
  const s = state();
  s.updatedAt = Date.now();
  const centre = nearestCentre();
  const id = centre?.id ?? null;
  if (id !== s.centreId) {
    s.centreId = id;
    events.push({ type: 'route', centreId: id });
    record('route', centre ? `Nearest safe centre is now ${centre.name}` : 'All evacuation routes cut off');
  }
  return events;
}

function setLevelInternal(to: Level, events: KioskEvent[]) {
  const s = state();
  if (to === s.level) return;
  events.push({ type: 'level', from: s.level, to });
  s.level = to;
  const water = s.waterCm !== null ? ` (water ${s.waterCm} cm)` : '';
  record('level', `${to}${water}`);
}

/** Force a level (hidden keys, or a device that already classifies). */
export function forceLevel(to: Level): KioskEvent[] {
  const s = state();
  const events: KioskEvent[] = [];
  s.pendingLevel = null;
  s.pendingCount = 0;
  setLevelInternal(to, events);
  return touch(events);
}

/** Simulate or report a water height directly in cm (keys, camera path). */
export function ingestWaterCm(cm: number, now = Date.now()): KioskEvent[] {
  const s = state();
  const events: KioskEvent[] = [];
  s.waterCm = Math.max(0, Math.round(cm * 10) / 10);
  s.readings.push({ t: now, cm: s.waterCm });
  s.readings = s.readings.filter((r) => now - r.t <= 120_000);

  const candidate = levelFor(s.waterCm);
  if (candidate === s.level) {
    s.pendingLevel = null;
    s.pendingCount = 0;
  } else if (candidate === s.pendingLevel) {
    s.pendingCount += 1;
    if (s.pendingCount >= AGREE_COUNT) {
      s.pendingLevel = null;
      s.pendingCount = 0;
      setLevelInternal(candidate, events);
    }
  } else {
    s.pendingLevel = candidate;
    s.pendingCount = 1;
  }
  return touch(events);
}

export interface DeviceReading {
  distance_mm?: number;
  water_cm?: number;
  level?: Level;
  light?: number;
  pir?: boolean;
  touch?: number;
  button?: boolean;
}

/** One message from the Mosaico: every sensor in one body. */
export function ingestDevice(r: DeviceReading): KioskEvent[] {
  const s = state();
  const events: KioskEvent[] = [];
  s.lastDeviceAt = Date.now();

  if (typeof r.distance_mm === 'number' && r.distance_mm > 0) {
    s.distanceMm = r.distance_mm;
    const cm = (s.config.emptyMm - r.distance_mm) / 10;
    events.push(...ingestWaterCm(cm));
  } else if (typeof r.water_cm === 'number') {
    events.push(...ingestWaterCm(r.water_cm));
  } else if (r.level && LEVELS.includes(r.level)) {
    events.push(...forceLevel(r.level));
  }

  if (typeof r.light === 'number') {
    if (r.light < s.config.darkBelow) {
      s.darkCount += 1;
      s.lightCount = 0;
      if (!s.powerOut && s.darkCount >= AGREE_COUNT) events.push(...setPower(true));
    } else {
      s.lightCount += 1;
      s.darkCount = 0;
      if (s.powerOut && s.lightCount >= AGREE_COUNT) events.push(...setPower(false));
    }
  }

  if (r.pir) events.push(...presence());

  if (typeof r.touch === 'number' && r.touch >= 0) {
    const langs: Lang[] = ['ms', 'zh', 'ta', 'en'];
    const lang = langs[r.touch];
    if (lang) events.push(...setLanguage(lang));
  }

  if (r.button) events.push(...requestCall());

  return touch(events);
}

export function setPower(out: boolean): KioskEvent[] {
  const s = state();
  if (s.powerOut === out) return [];
  s.powerOut = out;
  s.darkCount = 0;
  s.lightCount = 0;
  record('power', out ? 'Power cut at the kiosk, running on battery' : 'Power restored');
  return touch([{ type: 'power', out }]);
}

export function presence(): KioskEvent[] {
  const s = state();
  const now = Date.now();
  if (now - s.lastGreetAt < GREET_EVERY_MS) return [];
  s.lastGreetAt = now;
  return [{ type: 'presence' }];
}

export function setLanguage(lang: Lang): KioskEvent[] {
  const s = state();
  if (s.lang === lang) return [];
  s.lang = lang;
  return touch([{ type: 'language', lang }]);
}

export function setHazard(hazard: Hazard): KioskEvent[] {
  const s = state();
  if (s.hazard === hazard) return [];
  s.hazard = hazard;
  record('hazard', hazard === 'fire' ? 'FIRE reported in the building' : 'Back to flood watch');
  return touch([{ type: 'hazard', hazard }]);
}

export function setNeighbour(areaId: string, level: Level): KioskEvent[] {
  const s = state();
  if (!(areaId in s.neighbours) || s.neighbours[areaId] === level) return [];
  s.neighbours[areaId] = level;
  return touch([{ type: 'neighbours' }]);
}

export function requestCall(): KioskEvent[] {
  state().callRequestedAt = Date.now();
  record('help', 'Help requested, village contact called');
  return [{ type: 'call' }];
}

const URGENT = [
  'tak boleh jalan', 'tidak boleh jalan', 'cannot walk', "can't walk", 'wheelchair',
  'kerusi roda', 'warga emas', 'elderly', 'bedridden', 'terlantar', 'oku', 'baby', 'bayi',
  'pregnant', 'mengandung', 'trapped', 'terperangkap', 'sick', 'sakit', 'oxygen',
  'dialysis', 'alone', 'seorang diri', 'help', 'tolong', '不能走', '老人', 'உதவி',
];

export function addNote(text: string): Note | null {
  const clean = text.trim();
  if (clean.length < 3) return null;
  const s = state();
  const lower = clean.toLowerCase();
  const note: Note = {
    t: Date.now(),
    text: clean.slice(0, 300),
    urgent: URGENT.some((k) => lower.includes(k)),
  };
  if (s.notes.some((n) => n.text === note.text)) return null;
  s.notes = [note, ...s.notes].slice(0, 30);
  return note;
}

export function setChannel(channel: string | null) {
  state().channel = channel;
}

export function updateConfig(patch: Partial<KioskConfig>) {
  const s = state();
  for (const [k, v] of Object.entries(patch)) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      (s.config as unknown as Record<string, number>)[k] = v;
    }
  }
}

export function reset(): KioskEvent[] {
  const s = state();
  const keep = { channel: s.channel, lang: s.lang, config: s.config };
  g.__kiosk = { ...fresh(), ...keep };
  return [];
}

/** Public snapshot for the kiosk page, contact phone and device. */
export function snapshot() {
  const s = state();
  const centre = CENTRES.find((c) => c.id === s.centreId) ?? null;
  const rate = riseRate();
  return {
    hazard: s.hazard,
    level: s.level,
    waterCm: s.waterCm,
    distanceMm: s.distanceMm,
    risePerMin: rate === null ? null : Math.round(rate * 10) / 10,
    etaMin: (() => {
      const e = etaMinutes();
      return e === null ? null : Math.round(e * 10) / 10;
    })(),
    config: s.config,
    timeScale: TIME_SCALE,
    lang: s.lang,
    powerOut: s.powerOut,
    siren: s.hazard === 'fire' || s.level === 'EVACUATE',
    centre,
    areas: AREAS.map((a) => ({ ...a, level: areaLevel(a.id) })),
    notes: s.notes,
    history: s.history ?? [],
    callRequestedAt: s.callRequestedAt,
    deviceOnline: Date.now() - s.lastDeviceAt < 10_000,
    cameraOnline: (() => { const f = lastFrame(); return !!f && Date.now() - f.t < 10_000; })(),
    channel: s.channel,
    updatedAt: s.updatedAt,
  };
}

export type KioskSnapshot = ReturnType<typeof snapshot>;
