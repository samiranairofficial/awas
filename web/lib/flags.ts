// Flags: what the dashboard keeps an eye on.
//
// A kiosk reaching WATCH raises a CAUTION by itself. EVACUATE, a fire report or
// the help button raises an alert that waits for an operator (UNVERIFIED). The
// operator verifies it, which warns the whole area (WARNING), or dismisses it.
// One open flag per site: a caution that gets worse becomes the alert.

import { desc, eq, inArray } from 'drizzle-orm';
import { db } from './db/client';
import { flags as flagsTable } from './db/schema';
import { fireWarningAt, floodWarning, type Hazard, type Level } from './flood-data';
import {
  deviceIds,
  queueWrite,
  ready,
  recordEvent,
  snapshot,
  state,
  type KioskEvent,
} from './flood-state';
import { announce } from './kiosk-agent';
import { siteAreaId, siteContact, siteInfo, sitePlan } from './sites';
import type { Flag, FlagReason, FlagState } from './types';

interface FlagRow {
  id: string;
  siteId: string;
  areaId: string;
  deviceId: string;
  hazard: Hazard;
  reason: FlagReason;
  state: FlagState;
  openedAt: number;
  updatedAt: number;
  verifiedAt: number | null;
  dispatchedAt: number | null;
  dispatchNote: string | null;
}

const OPEN: FlagState[] = ['CAUTION', 'UNVERIFIED', 'WARNING'];
// Most urgent first: an alert waiting for a person, then a live warning, then a caution.
const URGENCY: Record<FlagState, number> = {
  UNVERIFIED: 0,
  WARNING: 1,
  CAUTION: 2,
  DISMISSED: 3,
  CLEARED: 3,
};

interface FlagStore {
  open: Map<string, FlagRow>;
  loaded?: Promise<void>;
}

const g = globalThis as unknown as { __awasFlags?: FlagStore };

function store(): FlagStore {
  if (!g.__awasFlags) g.__awasFlags = { open: new Map() };
  return g.__awasFlags;
}

/** Loads device state, then the flags that were still open when the server last stopped. */
export function readyFlags(): Promise<void> {
  const st = store();
  if (!st.loaded) {
    st.loaded = (async () => {
      await ready();
      const rows = await db().select().from(flagsTable).where(inArray(flagsTable.state, OPEN));
      for (const row of rows) st.open.set(row.id, row);
    })();
    st.loaded.catch(() => {
      st.loaded = undefined;
    });
  }
  return st.loaded;
}

function openFor(siteId: string): FlagRow | undefined {
  for (const f of store().open.values()) if (f.siteId === siteId) return f;
  return undefined;
}

function save(flag: FlagRow, isNew: boolean) {
  const row = { ...flag };
  queueWrite(() =>
    isNew
      ? db().insert(flagsTable).values(row)
      : db()
          .update(flagsTable)
          .set({
            state: row.state,
            hazard: row.hazard,
            reason: row.reason,
            updatedAt: row.updatedAt,
            verifiedAt: row.verifiedAt,
            dispatchedAt: row.dispatchedAt,
            dispatchNote: row.dispatchNote,
          })
          .where(eq(flagsTable.id, row.id)),
  );
}

function setState(flag: FlagRow, next: FlagState, note: string) {
  flag.state = next;
  flag.updatedAt = Date.now();
  if (!OPEN.includes(next)) store().open.delete(flag.id);
  recordEvent(flag.deviceId, 'flag', note);
  save(flag, false);
}

function raise(deviceId: string, to: 'CAUTION' | 'UNVERIFIED', hazard: Hazard, reason: FlagReason) {
  const siteId = state(deviceId).siteId;
  const site = siteInfo(siteId).name;
  const existing = openFor(siteId);
  const why =
    reason === 'fire' ? 'fire reported' : reason === 'help' ? 'help button pressed' : 'water at EVACUATE';

  if (!existing) {
    const now = Date.now();
    const flag: FlagRow = {
      id: `f_${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      siteId,
      areaId: siteAreaId(siteId),
      deviceId,
      hazard,
      reason,
      state: to,
      openedAt: now,
      updatedAt: now,
      verifiedAt: null,
      dispatchedAt: null,
      dispatchNote: null,
    };
    store().open.set(flag.id, flag);
    recordEvent(
      deviceId,
      'flag',
      to === 'CAUTION'
        ? `Caution flagged at ${site}: water at WATCH`
        : `Alert at ${site}: ${why}. Waiting for an operator`,
    );
    save(flag, true);
    return;
  }

  // A caution that gets worse becomes the alert. A warning already covers everything.
  if (existing.state === 'CAUTION' && to === 'UNVERIFIED') {
    existing.hazard = hazard;
    existing.reason = reason;
    existing.deviceId = deviceId;
    setState(existing, 'UNVERIFIED', `Alert at ${site}: ${why}. Waiting for an operator`);
  } else if (existing.state === 'UNVERIFIED' && hazard === 'fire' && existing.hazard !== 'fire') {
    existing.hazard = 'fire';
    existing.reason = 'fire';
    setState(existing, 'UNVERIFIED', `Alert at ${site}: fire reported. Waiting for an operator`);
  }
}

/** Turns what just happened at the kiosks into flags. Call before commit(). */
export function flagEvents(events: KioskEvent[]) {
  for (const e of events) {
    if (e.type === 'level') {
      if (e.to === 'WATCH') raise(e.deviceId, 'CAUTION', 'flood', 'level');
      else if (e.to === 'EVACUATE') raise(e.deviceId, 'UNVERIFIED', 'flood', 'level');
      else {
        // Back to safe: a caution nobody had to act on closes by itself.
        const flag = openFor(state(e.deviceId).siteId);
        if (flag?.state === 'CAUTION') {
          setState(flag, 'CLEARED', `Caution ended at ${siteInfo(flag.siteId).name}: water back to safe`);
        }
      }
    } else if (e.type === 'hazard' && e.hazard === 'fire') {
      raise(e.deviceId, 'UNVERIFIED', 'fire', 'fire');
    } else if (e.type === 'call') {
      raise(e.deviceId, 'UNVERIFIED', state(e.deviceId).hazard, 'help');
    }
  }
}

export type FlagAction = 'verify' | 'dismiss' | 'dispatch' | 'clear';

/** The longest note an operator can leave for dispatch. */
export const DISPATCH_NOTE_MAX = 1000;

/**
 * An operator's decision on a flag.
 * verify: the danger is real. The area is warned and its kiosks speak.
 * dismiss: a false alarm, or a caution that needs no more watching.
 * dispatch: the operator has passed it to emergency dispatch. Nothing is dialled
 *   here: this records the handover and the note. The warning stays live.
 * clear: a verified warning is over (cancelled before dispatch, resolved after).
 */
export async function actOnFlag(
  id: string,
  action: FlagAction,
  note = '',
): Promise<{ flag: Flag } | { error: string; status: number }> {
  const flag = store().open.get(id);
  if (!flag) return { error: 'This flag is closed or does not exist', status: 404 };
  const site = siteInfo(flag.siteId);

  if (action === 'verify') {
    if (flag.state === 'WARNING') return { error: 'This flag is already a warning', status: 409 };
    flag.verifiedAt = Date.now();
    setState(flag, 'WARNING', `Verified by operator: warning for ${site.areaName}`);
    await warnArea(flag);
  } else if (action === 'dismiss') {
    if (flag.state === 'WARNING') {
      return { error: 'A warning is cleared, not dismissed', status: 409 };
    }
    setState(flag, 'DISMISSED', `Dismissed by operator at ${site.name}`);
  } else if (action === 'dispatch') {
    if (flag.state !== 'WARNING') {
      return { error: 'Verify the alert before handing it to dispatch', status: 409 };
    }
    if (flag.dispatchedAt) return { error: 'This was already handed to dispatch', status: 409 };
    flag.dispatchedAt = Date.now();
    flag.dispatchNote = note.trim() || null;
    setState(flag, 'WARNING', `Handed to dispatch by operator: ${flag.hazard} at ${site.name}`);
  } else {
    if (flag.state !== 'WARNING') return { error: 'Only a warning can be cleared', status: 409 };
    setState(
      flag,
      'CLEARED',
      flag.dispatchedAt
        ? `Resolved by operator: warning ended for ${site.areaName}`
        : `Warning cleared by operator for ${site.areaName}`,
    );
  }
  return { flag: view(flag) };
}

/** Every kiosk in the warned area says it out loud, in its own language and then a second one. */
async function warnArea(flag: FlagRow) {
  const inArea = deviceIds().filter((id) => siteAreaId(state(id).siteId) === flag.areaId);
  await Promise.all(
    inArea.map(async (deviceId) => {
      const s = snapshot(deviceId);
      const second = s.lang === 'en' ? 'ms' : 'en';
      const centre = s.centre?.name ?? 'tingkat paling atas';
      const text = (lang: typeof s.lang) =>
        flag.hazard === 'fire' ? fireWarningAt(lang, s.fire) : floodWarning(lang, 'EVACUATE', centre, null);
      await announce(deviceId, text(s.lang), true);
      await announce(deviceId, text(second), false);
    }),
  );
}

function siteLevel(siteId: string): Level {
  const rank = { SAFE: 0, WATCH: 1, EVACUATE: 2 } as const;
  let worst: Level = 'SAFE';
  for (const id of deviceIds()) {
    const d = state(id);
    if (d.siteId === siteId && rank[d.level] > rank[worst]) worst = d.level;
  }
  return worst;
}

/** The place details dispatch needs, all from the site's own record. */
function handoverFor(flag: FlagRow): Flag['handover'] {
  const centre = snapshot(flag.deviceId).centre;
  return {
    assembly: sitePlan(flag.siteId).fire.assembly,
    centre: centre ? { name: centre.name, distanceKm: centre.distanceKm, route: centre.route } : null,
    contact: siteContact(flag.siteId),
  };
}

function view(flag: FlagRow): Flag {
  const site = siteInfo(flag.siteId);
  return {
    ...flag,
    siteName: site.name,
    areaName: site.areaName,
    districtName: site.districtName,
    level: siteLevel(flag.siteId),
    handover: handoverFor(flag),
  };
}

/** Open flags, most urgent first. */
export function openFlags(): Flag[] {
  return [...store().open.values()]
    .sort((a, b) => URGENCY[a.state] - URGENCY[b.state] || b.updatedAt - a.updatedAt)
    .map(view);
}

/** Areas under a verified warning right now, with the hazard. */
export function warnedAreas(): Map<string, Hazard> {
  const out = new Map<string, Hazard>();
  for (const f of store().open.values()) {
    if (f.state === 'WARNING') out.set(f.areaId, f.hazard === 'fire' ? 'fire' : out.get(f.areaId) ?? f.hazard);
  }
  return out;
}

/** Flags closed most recently, for the dashboard's history. */
export async function closedFlags(limit = 10): Promise<Flag[]> {
  const rows = await db()
    .select()
    .from(flagsTable)
    .where(inArray(flagsTable.state, ['DISMISSED', 'CLEARED']))
    .orderBy(desc(flagsTable.updatedAt))
    .limit(limit);
  return rows.map(view);
}
