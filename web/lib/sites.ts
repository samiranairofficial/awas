// Districts, areas, sites and evacuation centres, read once from the database
// and kept in memory. They change rarely; call loadReference() again after an edit.

import { asc } from 'drizzle-orm';
import type { Level } from './flood-data';
import { db } from './db/client';
import { areas, centres, districts, siteCentres, sites } from './db/schema';
import type { Centre, SiteInfo, SitePlan } from './types';

export interface AreaRow {
  id: string;
  districtId: string;
  name: string;
  lat: number;
  lng: number;
  sort: number;
  manualLevel: Level | null;
}

type SiteRow = typeof sites.$inferSelect;

interface Reference {
  districts: Map<string, { id: string; name: string }>;
  areas: Map<string, AreaRow>;
  sites: Map<string, SiteRow>;
  centresBySite: Map<string, Centre[]>;
}

const g = globalThis as unknown as { __awasRef?: Reference };

export async function loadReference(): Promise<void> {
  const [districtRows, areaRows, siteRows, centreRows, linkRows] = await Promise.all([
    db().select().from(districts),
    db().select().from(areas).orderBy(asc(areas.sort)),
    db().select().from(sites),
    db().select().from(centres),
    db().select().from(siteCentres).orderBy(asc(siteCentres.rank)),
  ]);

  const centreById = new Map(centreRows.map((c) => [c.id, c]));
  const centresBySite = new Map<string, Centre[]>();
  for (const link of linkRows) {
    const c = centreById.get(link.centreId);
    if (!c) continue;
    const list = centresBySite.get(link.siteId) ?? [];
    list.push({
      id: c.id,
      name: c.name,
      areaId: c.areaId,
      distanceKm: link.distanceKm,
      via: link.via,
      route: link.route,
      note: c.note,
    });
    centresBySite.set(link.siteId, list);
  }

  g.__awasRef = {
    districts: new Map(districtRows.map((d) => [d.id, d])),
    areas: new Map(areaRows.map((a) => [a.id, { ...a, manualLevel: a.manualLevel ?? null }])),
    sites: new Map(siteRows.map((s) => [s.id, s])),
    centresBySite,
  };
}

function ref(): Reference {
  if (!g.__awasRef) throw new Error('Site data is not loaded yet. Await ready() first.');
  return g.__awasRef;
}

function site(siteId: string): SiteRow {
  const row = ref().sites.get(siteId);
  if (!row) throw new Error(`Unknown site: ${siteId}`);
  return row;
}

export function allAreas(): AreaRow[] {
  return [...ref().areas.values()];
}

export function getArea(areaId: string): AreaRow | undefined {
  return ref().areas.get(areaId);
}

/** Areas of one district in display order. */
export function areasInDistrict(districtId: string): AreaRow[] {
  return allAreas().filter((a) => a.districtId === districtId);
}

export function siteIds(): string[] {
  return [...ref().sites.keys()];
}

export function hasSite(siteId: string): boolean {
  return ref().sites.has(siteId);
}

export function districtName(districtId: string): string {
  return ref().districts.get(districtId)?.name ?? '';
}

export function siteAreaId(siteId: string): string {
  return site(siteId).areaId;
}

export function siteInfo(siteId: string): SiteInfo {
  const s = site(siteId);
  const area = ref().areas.get(s.areaId);
  const district = area ? ref().districts.get(area.districtId) : undefined;
  return {
    id: s.id,
    name: s.name,
    type: s.type,
    access: s.access,
    areaId: s.areaId,
    areaName: area?.name ?? s.areaId,
    districtId: district?.id ?? '',
    districtName: district?.name ?? '',
    lat: s.lat,
    lng: s.lng,
  };
}

export function sitePlan(siteId: string): SitePlan {
  return site(siteId).plan;
}

export function siteContact(siteId: string): { name: string; phone: string } {
  const s = site(siteId);
  return { name: s.contactName, phone: s.contactPhone };
}

/** The site's evacuation centres, nearest first. */
export function centresFor(siteId: string): Centre[] {
  return ref().centresBySite.get(siteId) ?? [];
}
