// Fills an empty database with the Klang Valley sample data.

import { count } from 'drizzle-orm';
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

export async function seedIfEmpty(): Promise<boolean> {
  const [{ n }] = await db().select({ n: count() }).from(districts);
  if (n > 0) return false;

  const now = Date.now();
  await db().transaction(async (tx) => {
    await tx.insert(districts).values(SAMPLE_DISTRICTS);
    await tx.insert(areas).values(SAMPLE_AREAS);
    await tx.insert(centres).values(SAMPLE_CENTRES);
    await tx.insert(sites).values(
      SAMPLE_SITES.map(({ centres: _centres, ...site }) => site),
    );
    await tx.insert(siteCentres).values(
      SAMPLE_SITES.flatMap((site) =>
        site.centres.map((c, rank) => ({ siteId: site.id, rank, ...c })),
      ),
    );
    await tx.insert(devices).values(
      SAMPLE_DEVICES.map((d) => ({ ...d, config: defaultConfig(), updatedAt: now })),
    );
  });
  return true;
}
