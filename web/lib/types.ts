// Shared shapes for sites, plans and devices. No runtime code, so both the
// server and client pages can import from here.

import type { Hazard, Lang, Level } from './flood-data';

export type SiteType = 'taman' | 'apartment' | 'office' | 'station';
export type SiteAccess = 'public' | 'private';

export interface FirePlan {
  building: string;
  exits: string;
  /** Assembly point (kawasan berkumpul). */
  assembly: string;
  warden: string;
  steps: string[];
  stepsMs: string[];
  /** Spoken fire warning per language. Falls back to a standard sentence naming the assembly point. */
  spoken?: Partial<Record<Lang, string>>;
}

/** A site's own evacuation plan. The agent never goes beyond what is written here. */
export interface SitePlan {
  fire: FirePlan;
  avoidRoads: string[];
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
}

export interface Centre {
  id: string;
  name: string;
  areaId: string;
  distanceKm: number;
  /** Areas the route passes through. A flooded area blocks the route. */
  via: string[];
  route: string;
  note: string;
}

export interface SiteInfo {
  id: string;
  name: string;
  type: SiteType;
  access: SiteAccess;
  areaId: string;
  areaName: string;
  districtId: string;
  districtName: string;
  lat: number;
  lng: number;
}

/** One line per device for lists, the simulator and the dashboard. */
export interface DeviceSummary {
  id: string;
  name: string;
  site: SiteInfo;
  hazard: Hazard;
  level: Level;
  waterCm: number | null;
  risePerMin: number | null;
  etaMin: number | null;
  powerOut: boolean;
  siren: boolean;
  online: boolean;
  lastSeenAt: number | null;
  updatedAt: number;
}

/** Why a flag was raised. */
export type FlagReason = 'level' | 'fire' | 'help';

/**
 * CAUTION: raised by itself at WATCH, needs nobody.
 * UNVERIFIED: an alert waiting for an operator to check.
 * WARNING: an operator verified it, and the area is being warned.
 * DISMISSED and CLEARED are closed.
 */
export type FlagState = 'CAUTION' | 'UNVERIFIED' | 'WARNING' | 'DISMISSED' | 'CLEARED';

export interface Flag {
  id: string;
  siteId: string;
  siteName: string;
  areaId: string;
  areaName: string;
  districtName: string;
  deviceId: string;
  hazard: Hazard;
  reason: FlagReason;
  state: FlagState;
  /** The site's level right now, which may have moved since the flag opened. */
  level: Level;
  openedAt: number;
  updatedAt: number;
  /** When an operator verified it and the area was warned. */
  verifiedAt: number | null;
  /** When the operator passed it to emergency dispatch. The warning stays live after this. */
  dispatchedAt: number | null;
  /** What the operator told dispatch: people at risk, what was said. */
  dispatchNote: string | null;
  /** What dispatch needs to know about the place, from the site's own record. */
  handover: {
    assembly: string;
    centre: { name: string; distanceKm: number; route: string } | null;
    contact: { name: string; phone: string };
  };
}
