// What other screens and the citizen app read about areas and sites: where they
// are, how bad things are there right now, and each site's own plan.

import {
  EMERGENCY_NUMBERS,
  FLOOD_STEPS,
  FLOOD_STEPS_MS,
  type Hazard,
  type Level,
} from './flood-data';
import { warnedAreas } from './flags';
import { areaLevel, nearestCentre, summaries } from './flood-state';
import {
  allAreas,
  centresFor,
  districtName,
  siteContact,
  siteIds,
  siteInfo,
  sitePlan,
} from './sites';
import type { DeviceSummary } from './types';

const RANK: Record<Level, number> = { SAFE: 0, WATCH: 1, EVACUATE: 2 };

/** A site is as bad as its worst kiosk. Fire at any kiosk means fire at the site. */
function statusFrom(devices: DeviceSummary[]): { hazard: Hazard; level: Level } {
  let level: Level = 'SAFE';
  let hazard: Hazard = 'flood';
  for (const d of devices) {
    if (RANK[d.level] > RANK[level]) level = d.level;
    if (d.hazard === 'fire') hazard = 'fire';
  }
  return { hazard, level };
}

export function siteSummaries() {
  const devices = summaries();
  return siteIds().map((id) => {
    const own = devices.filter((d) => d.site.id === id);
    return { ...siteInfo(id), ...statusFrom(own), devices: own.map((d) => d.id) };
  });
}

export function areaSummaries() {
  const sites = siteSummaries();
  const warned = warnedAreas();
  return allAreas().map((a) => {
    const inArea = sites.filter((s) => s.areaId === a.id);
    return {
      id: a.id,
      name: a.name,
      districtId: a.districtId,
      districtName: districtName(a.districtId),
      lat: a.lat,
      lng: a.lng,
      level: areaLevel(a.id),
      hazard: (inArea.some((s) => s.hazard === 'fire') ? 'fire' : 'flood') as Hazard,
      sites: inArea.map((s) => s.id),
      // Set while an operator-verified warning covers this area. Null otherwise.
      warning: warned.has(a.id) ? { hazard: warned.get(a.id) as Hazard } : null,
    };
  });
}

/** One site in full: its status, its own plan, and where it sends people. */
export function siteDetail(siteId: string) {
  const devices = summaries().filter((d) => d.site.id === siteId);
  const plan = sitePlan(siteId);
  const nearest = devices.length ? nearestCentre(devices[0].id) : null;
  return {
    site: { ...siteInfo(siteId), ...statusFrom(devices), contact: siteContact(siteId) },
    plan: {
      flood: {
        steps: {
          SAFE: { en: FLOOD_STEPS.SAFE, ms: FLOOD_STEPS_MS.SAFE },
          WATCH: { en: FLOOD_STEPS.WATCH, ms: FLOOD_STEPS_MS.WATCH },
          EVACUATE: { en: FLOOD_STEPS.EVACUATE, ms: FLOOD_STEPS_MS.EVACUATE },
        },
      },
      fire: {
        building: plan.fire.building,
        exits: plan.fire.exits,
        assembly: plan.fire.assembly,
        warden: plan.fire.warden,
        steps: { en: plan.fire.steps, ms: plan.fire.stepsMs },
      },
      avoidRoads: plan.avoidRoads,
      emergencyNumbers: EMERGENCY_NUMBERS,
    },
    // Nearest first. A centre is unreachable while its route crosses an area at EVACUATE.
    centres: centresFor(siteId).map((c) => ({
      ...c,
      reachable: c.via.every((id) => areaLevel(id) !== 'EVACUATE'),
    })),
    nearestCentreId: nearest?.id ?? null,
    devices,
    sampleData: true,
  };
}
