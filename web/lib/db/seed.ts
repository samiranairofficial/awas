// Fills the database with the Klang Valley sample data, and tops up a database
// that was filled by an older version of the sample data.

import { eq } from 'drizzle-orm';
import {
  SAMPLE_AREAS,
  SAMPLE_CENTRES,
  SAMPLE_DEVICES,
  SAMPLE_DISTRICTS,
  SAMPLE_SITES,
} from '../sample-data';
import type { KioskConfig } from '../types';
import { db } from './client';
import { areas, centres, devices, districts, siteCentres, sites } from './schema';

/** Thresholds for a new device. The env names match the prototype. */
export function defaultConfig(): KioskConfig {
  return {
    emptyMm: Number(process.env.FLOOD_EMPTY_MM ?? 200),
    watchCm: Number(process.env.FLOOD_WATCH_CM ?? 6),
    evacuateCm: Number(process.env.FLOOD_EVACUATE_CM ?? 12),
    darkBelow: Number(process.env.FLOOD_DARK_BELOW ?? 10),
  };
}

/**
 * Adds every sample district, site and device the database does not have yet,
 * with their areas and centres. An empty database gets all of them. Rows that
 * are already there are left as they are, so stored readings, levels and any
 * later edits are kept.
 *
 * One thing does move: a device that already exists and whose sample site is
 * in a newly added district is pointed at that site. That is how `kiosk-1`,
 * the real Mosaico, reaches Hulu Langat on a database made before that
 * district existed. It happens once, when the district is added.
 *
 * Returns true when anything was added.
 */
export async function seedSample(): Promise<boolean> {
  const have = new Set((await db().select({ id: districts.id }).from(districts)).map((r) => r.id));
  const fresh = new Set(SAMPLE_DISTRICTS.filter((d) => !have.has(d.id)).map((d) => d.id));

  const freshAreas = new Set(SAMPLE_AREAS.filter((a) => fresh.has(a.districtId)).map((a) => a.id));
  const freshSites = new Set(SAMPLE_SITES.filter((s) => freshAreas.has(s.areaId)).map((s) => s.id));
  const haveSites = new Set((await db().select({ id: sites.id }).from(sites)).map((r) => r.id));
  const newSites = SAMPLE_SITES.filter((s) => !haveSites.has(s.id));
  const haveDevices = new Set((await db().select({ id: devices.id }).from(devices)).map((r) => r.id));
  const newDevices = SAMPLE_DEVICES.filter((d) => !haveDevices.has(d.id));
  if (fresh.size === 0 && newSites.length === 0 && newDevices.length === 0) return false;

  const now = Date.now();
  await db().transaction(async (tx) => {
    await tx.insert(districts).values(SAMPLE_DISTRICTS).onConflictDoNothing();
    await tx.insert(areas).values(SAMPLE_AREAS).onConflictDoNothing();
    await tx.insert(centres).values(SAMPLE_CENTRES).onConflictDoNothing();
    if (newSites.length > 0) {
      await tx.insert(sites).values(newSites.map(({ centres: _centres, ...site }) => site));
      await tx.insert(siteCentres).values(
        newSites.flatMap((site) => site.centres.map((c, rank) => ({ siteId: site.id, rank, ...c }))),
      );
    }
    for (const d of SAMPLE_DEVICES) {
      if (have.size > 0 && freshSites.has(d.siteId)) {
        await tx
          .update(devices)
          .set({ siteId: d.siteId, name: d.name, updatedAt: now })
          .where(eq(devices.id, d.id));
      }
    }
    if (newDevices.length > 0) {
      await tx
        .insert(devices)
        .values(newDevices.map((d) => ({ ...d, config: defaultConfig(), updatedAt: now })));
    }
  });
  return true;
}
