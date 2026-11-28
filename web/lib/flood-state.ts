// Live state for every kiosk. Held in memory for speed (a device posts every
// 2 s) and written through to the database, so a restart picks up where it left
// off. Stored on globalThis so Next.js hot reloads in dev do not wipe it.

import { and, asc, desc, eq, gte } from 'drizzle-orm';
import { LEVELS, type Hazard, type Lang, type Level } from './flood-data';
import { db, ensureMigrated } from './db/client';
import {
  areas as areasTable,
  devices as devicesTable,
  events as eventsTable,
  notes as notesTable,
  readings as readingsTable,
} from './db/schema';
import { seedIfEmpty } from './db/seed';
import { DEFAULT_DEVICE_ID } from './sample-data';
import {
  allAreas,
  areasInDistrict,
  centresFor,
  getArea,
  loadReference,
  siteAreaId,
  siteContact,
  siteInfo,
  sitePlan,
} from './sites';
import type { Centre, DeviceSummary, KioskConfig } from './types';

export { DEFAULT_DEVICE_ID };
export type { KioskConfig };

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
  kind: 'level' | 'hazard' | 'power' | 'route' | 'help' | 'flag';
  text: string;
}

/** Something changed at one device. The agent for that device reacts to it. */
export type KioskEvent = { deviceId: string } & (
  | { type: 'level'; from: Level; to: Level }
  | { type: 'hazard'; hazard: Hazard }
  | { type: 'power'; out: boolean }
  | { type: 'presence' }
  | { type: 'language'; lang: Lang }
  | { type: 'route'; centreId: string | null }
  | { type: 'neighbours' }
  | { type: 'call' }
);

interface DeviceState {
  id: string;
  name: string;
  siteId: string;
  config: KioskConfig;
  hazard: Hazard;
  level: Level;
  waterCm: number | null;
  distanceMm: number | null;
  readings: Reading[];
  pendingLevel: Level | null;
  pendingCount: number;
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

interface Store {
  devices: Map<string, DeviceState>;
  /** Levels set by hand for an area, on top of what its devices report. */
  manual: Map<string, Level>;
  /** Database writes waiting for the next commit(). */
  pending: Array<() => Promise<unknown>>;
  /** Devices whose row needs saving on the next commit(). */
  dirty: Set<string>;
  flushing: Promise<void>;
  ready?: Promise<void>;
}

const g = globalThis as unknown as { __awas?: Store };

function store(): Store {
  if (!g.__awas) {
    g.__awas = {
      devices: new Map(),
      manual: new Map(),
      pending: [],
      dirty: new Set(),
      flushing: Promise.resolve(),
    };
  }
  return g.__awas;
}

/** Readings must agree this many times in a row before the level changes. */
const AGREE_COUNT = 3;
const GREET_EVERY_MS = 60_000;
const RATE_WINDOW_MS = 30_000;
const READING_WINDOW_MS = 120_000;
const ONLINE_WITHIN_MS = 10_000;
const MAX_NOTES = 30;
const MAX_HISTORY = 40;
/**
 * Demo time compression: a bottle fills in seconds, a real flood rises over
 * minutes or hours. With 60, one real second counts as one flood minute.
 * Set KIOSK_TIME_SCALE=1 for real time.
 */
const TIME_SCALE = Number(process.env.KIOSK_TIME_SCALE ?? 60);

const RANK: Record<Level, number> = { SAFE: 0, WATCH: 1, EVACUATE: 2 };

// ---------------------------------------------------------------- start-up

/**
 * Prepares the database (tables, sample data) and loads every device into
 * memory. Every route awaits this first; it only does the work once.
 */
export function ready(): Promise<void> {
  const st = store();
  if (!st.ready) {
    st.ready = (async () => {
      await ensureMigrated();
      await seedIfEmpty();
      await loadReference();
      await hydrate();
    })();
    // A failed start-up (e.g. the disk was not writable) is retried on the next request.
    st.ready.catch(() => {
      st.ready = undefined;
    });
  }
  return st.ready;
}

async function hydrate() {
  const st = store();
  const now = Date.now();

  st.manual.clear();
  for (const a of allAreas()) {
    if (a.manualLevel && a.manualLevel !== 'SAFE') st.manual.set(a.id, a.manualLevel);
  }

  const rows = await db().select().from(devicesTable);
  for (const row of rows) {
    const [recent, noteRows, eventRows] = await Promise.all([
      db()
        .select()
        .from(readingsTable)
        .where(and(eq(readingsTable.deviceId, row.id), gte(readingsTable.t, now - READING_WINDOW_MS)))
        .orderBy(asc(readingsTable.t)),
      db()
        .select()
        .from(notesTable)
        .where(eq(notesTable.deviceId, row.id))
        .orderBy(desc(notesTable.t))
        .limit(MAX_NOTES),
      db()
        .select()
        .from(eventsTable)
        .where(eq(eventsTable.deviceId, row.id))
        .orderBy(desc(eventsTable.t))
        .limit(MAX_HISTORY),
    ]);

    st.devices.set(row.id, {
      id: row.id,
      name: row.name,
      siteId: row.siteId,
      config: row.config,
      hazard: row.hazard,
      level: row.level,
      waterCm: row.waterCm,
      distanceMm: row.distanceMm,
      readings: recent
        .filter((r) => r.waterCm !== null)
        .map((r) => ({ t: r.t, cm: r.waterCm as number })),
      pendingLevel: null,
      pendingCount: 0,
      lang: row.lang,
      powerOut: row.powerOut,
      darkCount: 0,
      lightCount: 0,
      lastGreetAt: 0,
      lastDeviceAt: row.lastSeenAt ?? 0,
      notes: noteRows.map((n) => ({ t: n.t, text: n.text, urgent: n.urgent })),
      history: eventRows.map((e) => ({
        t: e.t,
        kind: e.kind as HistoryItem['kind'],
        text: e.text,
      })),
      callRequestedAt: 0,
      // Agent sessions do not survive a restart; the kiosk page starts a new one.
      channel: null,
      centreId: null,
      updatedAt: row.updatedAt,
    });
  }

  for (const d of st.devices.values()) {
    d.centreId = nearestCentre(d.id)?.id ?? null;
  }
}

/**
 * Writes everything queued since the last call. Routes await this before
 * replying. A failed write is logged and never blocks the reply to a device.
 */
export function commit(): Promise<void> {
  const st = store();
  st.flushing = st.flushing.then(async () => {
    const jobs = st.pending.splice(0);
    const dirty = [...st.dirty];
    st.dirty.clear();
    for (const job of jobs) {
      try {
        await job();
      } catch (err) {
        console.error('[store] write failed:', err);
      }
    }
    for (const id of dirty) {
      const d = st.devices.get(id);
      if (!d) continue;
      try {
        await db()
          .update(devicesTable)
          .set({
            hazard: d.hazard,
            level: d.level,
            waterCm: d.waterCm,
            distanceMm: d.distanceMm,
            lang: d.lang,
            powerOut: d.powerOut,
            config: d.config,
            lastSeenAt: d.lastDeviceAt || null,
            updatedAt: d.updatedAt,
          })
          .where(eq(devicesTable.id, id));
      } catch (err) {
        console.error('[store] device save failed:', err);
      }
    }
  });
  return st.flushing;
}

// ---------------------------------------------------------------- lookups

export function hasDevice(deviceId: string): boolean {
  return store().devices.has(deviceId);
}

export function deviceIds(): string[] {
  return [...store().devices.keys()];
}

export function state(deviceId: string): DeviceState {
  const s = store().devices.get(deviceId);
  if (!s) throw new Error(`Unknown device: ${deviceId}`);
  return s;
}

function levelFor(s: DeviceState, cm: number): Level {
  const { watchCm, evacuateCm } = s.config;
  if (cm >= evacuateCm) return 'EVACUATE';
  if (cm >= watchCm) return 'WATCH';
  return 'SAFE';
}

/** An area is as bad as its worst kiosk, or the level set by hand if that is higher. */
export function areaLevel(areaId: string): Level {
  const st = store();
  let worst: Level = st.manual.get(areaId) ?? 'SAFE';
  for (const d of st.devices.values()) {
    if (siteAreaId(d.siteId) === areaId && RANK[d.level] > RANK[worst]) worst = d.level;
  }
  return worst;
}

/** Nearest centre whose route does not pass through an area at EVACUATE. */
export function nearestCentre(deviceId: string): Centre | null {
  const s = state(deviceId);
  return (
    centresFor(s.siteId).find((c) => c.via.every((id) => areaLevel(id) !== 'EVACUATE')) ?? null
  );
}

/** Water rise in cm per minute over the last 30 s, or null without enough data. */
export function riseRate(deviceId: string): number | null {
  const now = Date.now();
  const recent = state(deviceId).readings.filter((r) => now - r.t <= RATE_WINDOW_MS);
  if (recent.length < 3) return null;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const minutes = ((last.t - first.t) / 60_000) * TIME_SCALE;
  if (minutes <= 0) return null;
  return (last.cm - first.cm) / minutes;
}

/** Minutes until EVACUATE at the current rate, or null if not rising. */
export function etaMinutes(deviceId: string): number | null {
  const s = state(deviceId);
  const rate = riseRate(deviceId);
  if (rate === null || rate < 0.3 || s.waterCm === null) return null;
  if (s.level === 'EVACUATE') return null;
  return Math.max(0, (s.config.evacuateCm - s.waterCm) / rate);
}

// ---------------------------------------------------------------- changes

function record(s: DeviceState, kind: HistoryItem['kind'], text: string) {
  const item: HistoryItem = { t: Date.now(), kind, text };
  s.history = [item, ...(s.history ?? [])].slice(0, MAX_HISTORY);
  store().pending.push(() =>
    db().insert(eventsTable).values({ ...item, deviceId: s.id, siteId: s.siteId }),
  );
}

/**
 * Called after every change to one device. A level change can open or cut a
 * route for other kiosks too, so every kiosk's nearest centre is re-checked.
 */
function touch(s: DeviceState, events: KioskEvent[]): KioskEvent[] {
  const st = store();
  s.updatedAt = Date.now();
  st.dirty.add(s.id);
  for (const d of st.devices.values()) {
    const centre = nearestCentre(d.id);
    const id = centre?.id ?? null;
    if (id === d.centreId) continue;
    d.centreId = id;
    d.updatedAt = Date.now();
    events.push({ deviceId: d.id, type: 'route', centreId: id });
    record(
      d,
      'route',
      centre ? `Nearest safe centre is now ${centre.name}` : 'All evacuation routes cut off',
    );
  }
  return events;
}

function setLevelInternal(s: DeviceState, to: Level, events: KioskEvent[]) {
  if (to === s.level) return;
  events.push({ deviceId: s.id, type: 'level', from: s.level, to });
  s.level = to;
  const water = s.waterCm !== null ? ` (water ${s.waterCm} cm)` : '';
  record(s, 'level', `${to}${water}`);
}

/** Adds a line to a kiosk's record, kept in the database. */
export function recordEvent(deviceId: string, kind: HistoryItem['kind'], text: string) {
  record(state(deviceId), kind, text);
}

/** Queues a database write for the next commit(). */
export function queueWrite(job: () => Promise<unknown>) {
  store().pending.push(job);
}

/** Force a level (demo keys, simulator, or a device that already classifies). */
export function forceLevel(deviceId: string, to: Level): KioskEvent[] {
  const s = state(deviceId);
  const events: KioskEvent[] = [];
  s.pendingLevel = null;
  s.pendingCount = 0;
  setLevelInternal(s, to, events);
  return touch(s, events);
}

/** Apply a water height in cm. Stored as a reading. */
export function ingestWaterCm(
  deviceId: string,
  cm: number,
  now = Date.now(),
  raw: { distanceMm?: number; light?: number } = {},
): KioskEvent[] {
  const s = state(deviceId);
  const events: KioskEvent[] = [];
  s.waterCm = Math.max(0, Math.round(cm * 10) / 10);
  s.readings.push({ t: now, cm: s.waterCm });
  s.readings = s.readings.filter((r) => now - r.t <= READING_WINDOW_MS);

  const candidate = levelFor(s, s.waterCm);
  if (candidate === s.level) {
    s.pendingLevel = null;
    s.pendingCount = 0;
  } else if (candidate === s.pendingLevel) {
    s.pendingCount += 1;
    if (s.pendingCount >= AGREE_COUNT) {
      s.pendingLevel = null;
      s.pendingCount = 0;
      setLevelInternal(s, candidate, events);
    }
  } else {
    s.pendingLevel = candidate;
    s.pendingCount = 1;
  }

  const row = {
    deviceId: s.id,
    t: now,
    distanceMm: raw.distanceMm ?? null,
    waterCm: s.waterCm,
    light: raw.light ?? null,
    level: s.level,
  };
  store().pending.push(() => db().insert(readingsTable).values(row));
  return touch(s, events);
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
export function ingestDevice(deviceId: string, r: DeviceReading): KioskEvent[] {
  const s = state(deviceId);
  const events: KioskEvent[] = [];
  const now = Date.now();
  s.lastDeviceAt = now;
  const light = typeof r.light === 'number' ? r.light : undefined;

  if (typeof r.distance_mm === 'number' && r.distance_mm > 0) {
    s.distanceMm = r.distance_mm;
    const cm = (s.config.emptyMm - r.distance_mm) / 10;
    events.push(...ingestWaterCm(deviceId, cm, now, { distanceMm: r.distance_mm, light }));
  } else if (typeof r.water_cm === 'number') {
    events.push(...ingestWaterCm(deviceId, r.water_cm, now, { light }));
  } else if (r.level && LEVELS.includes(r.level)) {
    events.push(...forceLevel(deviceId, r.level));
  }

  if (light !== undefined) {
    if (light < s.config.darkBelow) {
      s.darkCount += 1;
      s.lightCount = 0;
      if (!s.powerOut && s.darkCount >= AGREE_COUNT) events.push(...setPower(deviceId, true));
    } else {
      s.lightCount += 1;
      s.darkCount = 0;
      if (s.powerOut && s.lightCount >= AGREE_COUNT) events.push(...setPower(deviceId, false));
    }
  }

  if (r.pir) events.push(...presence(deviceId));

  if (typeof r.touch === 'number' && r.touch >= 0) {
    const langs: Lang[] = ['ms', 'zh', 'ta', 'en'];
    const lang = langs[r.touch];
    if (lang) events.push(...setLanguage(deviceId, lang));
  }

  if (r.button) events.push(...requestCall(deviceId));

  return touch(s, events);
}

export function setPower(deviceId: string, out: boolean): KioskEvent[] {
  const s = state(deviceId);
  if (s.powerOut === out) return [];
  s.powerOut = out;
  s.darkCount = 0;
  s.lightCount = 0;
  record(s, 'power', out ? 'Power cut at the kiosk, running on battery' : 'Power restored');
  return touch(s, [{ deviceId, type: 'power', out }]);
}

export function presence(deviceId: string): KioskEvent[] {
  const s = state(deviceId);
  const now = Date.now();
  if (now - s.lastGreetAt < GREET_EVERY_MS) return [];
  s.lastGreetAt = now;
  return [{ deviceId, type: 'presence' }];
}

export function setLanguage(deviceId: string, lang: Lang): KioskEvent[] {
  const s = state(deviceId);
  if (s.lang === lang) return [];
  s.lang = lang;
  return touch(s, [{ deviceId, type: 'language', lang }]);
}

export function setHazard(deviceId: string, hazard: Hazard): KioskEvent[] {
  const s = state(deviceId);
  if (s.hazard === hazard) return [];
  s.hazard = hazard;
  record(s, 'hazard', hazard === 'fire' ? 'FIRE reported in the building' : 'Back to flood watch');
  return touch(s, [{ deviceId, type: 'hazard', hazard }]);
}

/**
 * Set an area's level by hand (simulator, or an area with no kiosk of its own).
 * SAFE clears it, so the area follows its kiosks again. Returns the events for
 * every kiosk in the same district, since their routes may have changed.
 */
export function setAreaLevel(areaId: string, level: Level): KioskEvent[] {
  const st = store();
  const area = getArea(areaId);
  if (!area) return [];
  const current = st.manual.get(areaId) ?? 'SAFE';
  if (current === level) return [];
  if (level === 'SAFE') st.manual.delete(areaId);
  else st.manual.set(areaId, level);
  st.pending.push(() =>
    db()
      .update(areasTable)
      .set({ manualLevel: level === 'SAFE' ? null : level })
      .where(eq(areasTable.id, areaId)),
  );

  const events: KioskEvent[] = [];
  let anyDevice: DeviceState | null = null;
  for (const d of st.devices.values()) {
    if (siteInfo(d.siteId).districtId !== area.districtId) continue;
    d.updatedAt = Date.now();
    events.push({ deviceId: d.id, type: 'neighbours' });
    anyDevice ??= d;
  }
  return anyDevice ? touch(anyDevice, events) : events;
}

export function requestCall(deviceId: string): KioskEvent[] {
  const s = state(deviceId);
  s.callRequestedAt = Date.now();
  record(s, 'help', 'Help requested, village contact called');
  return touch(s, [{ deviceId, type: 'call' }]);
}

const URGENT = [
  'tak boleh jalan', 'tidak boleh jalan', 'cannot walk', "can't walk", 'wheelchair',
  'kerusi roda', 'warga emas', 'elderly', 'bedridden', 'terlantar', 'oku', 'baby', 'bayi',
  'pregnant', 'mengandung', 'trapped', 'terperangkap', 'sick', 'sakit', 'oxygen',
  'dialysis', 'alone', 'seorang diri', 'help', 'tolong', '不能走', '老人', 'உதவி',
];

export function addNote(deviceId: string, text: string): Note | null {
  const clean = text.trim();
  if (clean.length < 3) return null;
  const s = state(deviceId);
  const lower = clean.toLowerCase();
  const note: Note = {
    t: Date.now(),
    text: clean.slice(0, 300),
    urgent: URGENT.some((k) => lower.includes(k)),
  };
  if (s.notes.some((n) => n.text === note.text)) return null;
  s.notes = [note, ...s.notes].slice(0, MAX_NOTES);
  s.updatedAt = Date.now();
  store().pending.push(() => db().insert(notesTable).values({ ...note, deviceId }));
  return note;
}

export function setChannel(deviceId: string, channel: string | null) {
  state(deviceId).channel = channel;
}

export function updateConfig(deviceId: string, patch: Partial<KioskConfig>) {
  const s = state(deviceId);
  for (const [k, v] of Object.entries(patch)) {
    if (k in s.config && typeof v === 'number' && Number.isFinite(v)) {
      (s.config as unknown as Record<string, number>)[k] = v;
    }
  }
  touch(s, []);
}

/**
 * Back to a calm kiosk: SAFE, flood watch, power on, and the hand-set levels of
 * its district cleared. Stored readings and the event record are kept.
 */
export function reset(deviceId: string): KioskEvent[] {
  const st = store();
  const s = state(deviceId);
  Object.assign(s, {
    hazard: 'flood',
    level: 'SAFE',
    waterCm: null,
    distanceMm: null,
    readings: [],
    pendingLevel: null,
    pendingCount: 0,
    powerOut: false,
    darkCount: 0,
    lightCount: 0,
    lastGreetAt: 0,
    notes: [],
    history: [],
    callRequestedAt: 0,
  } satisfies Partial<DeviceState>);

  for (const a of areasInDistrict(siteInfo(s.siteId).districtId)) {
    if (!st.manual.has(a.id)) continue;
    st.manual.delete(a.id);
    st.pending.push(() =>
      db().update(areasTable).set({ manualLevel: null }).where(eq(areasTable.id, a.id)),
    );
  }
  for (const d of st.devices.values()) d.centreId = nearestCentre(d.id)?.id ?? null;
  s.updatedAt = Date.now();
  st.dirty.add(s.id);
  return [];
}

// ---------------------------------------------------------------- views

/** Public snapshot for the kiosk page, resident app, contact phone and device. */
export function snapshot(deviceId: string) {
  const s = state(deviceId);
  const site = siteInfo(s.siteId);
  const plan = sitePlan(s.siteId);
  const centres = centresFor(s.siteId);
  const centre = centres.find((c) => c.id === s.centreId) ?? null;
  const rate = riseRate(deviceId);
  const eta = etaMinutes(deviceId);
  const districtAreas = areasInDistrict(site.districtId).map((a) => ({
    id: a.id,
    name: a.name,
    home: a.id === site.areaId,
    level: areaLevel(a.id),
  }));
  return {
    deviceId: s.id,
    deviceName: s.name,
    site,
    fire: plan.fire,
    avoidRoads: plan.avoidRoads,
    contact: siteContact(s.siteId),
    hazard: s.hazard,
    level: s.level,
    waterCm: s.waterCm,
    distanceMm: s.distanceMm,
    risePerMin: rate === null ? null : Math.round(rate * 10) / 10,
    etaMin: eta === null ? null : Math.round(eta * 10) / 10,
    config: s.config,
    timeScale: TIME_SCALE,
    lang: s.lang,
    powerOut: s.powerOut,
    siren: s.hazard === 'fire' || s.level === 'EVACUATE',
    centre,
    centres,
    // The kiosk's own area first, then the rest of its district.
    areas: [...districtAreas.filter((a) => a.home), ...districtAreas.filter((a) => !a.home)],
    notes: s.notes,
    history: s.history ?? [],
    callRequestedAt: s.callRequestedAt,
    deviceOnline: Date.now() - s.lastDeviceAt < ONLINE_WITHIN_MS,
    lastSeenAt: s.lastDeviceAt || null,
    channel: s.channel,
    updatedAt: s.updatedAt,
  };
}

export type KioskSnapshot = ReturnType<typeof snapshot>;

/** One line per device, for lists. */
export function summaries(): DeviceSummary[] {
  return deviceIds().map((id) => {
    const s = snapshot(id);
    return {
      id: s.deviceId,
      name: s.deviceName,
      site: s.site,
      hazard: s.hazard,
      level: s.level,
      waterCm: s.waterCm,
      risePerMin: s.risePerMin,
      etaMin: s.etaMin,
      powerOut: s.powerOut,
      siren: s.siren,
      online: s.deviceOnline,
      lastSeenAt: s.lastSeenAt,
      updatedAt: s.updatedAt,
    };
  });
}

/** Stored readings for one device, newest first. Read from the database. */
export async function storedReadings(deviceId: string, limit = 120) {
  await commit();
  return db()
    .select({
      t: readingsTable.t,
      waterCm: readingsTable.waterCm,
      distanceMm: readingsTable.distanceMm,
      light: readingsTable.light,
      level: readingsTable.level,
    })
    .from(readingsTable)
    .where(eq(readingsTable.deviceId, deviceId))
    .orderBy(desc(readingsTable.t), desc(readingsTable.id))
    .limit(limit);
}
