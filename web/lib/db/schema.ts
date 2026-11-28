// Database tables. SQLite through Drizzle.
// Relative imports only: drizzle-kit loads this file without the "@/" alias.

import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { Hazard, Lang, Level } from '../flood-data';
import type { FlagReason, FlagState, KioskConfig, SiteAccess, SitePlan, SiteType } from '../types';

export const districts = sqliteTable('districts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
});

export const areas = sqliteTable('areas', {
  id: text('id').primaryKey(),
  districtId: text('district_id')
    .notNull()
    .references(() => districts.id),
  name: text('name').notNull(),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  /** Display order inside the district. */
  sort: integer('sort').notNull().default(0),
  /** Level set by hand for an area, on top of what its devices report. */
  manualLevel: text('manual_level').$type<Level>(),
});

export const sites = sqliteTable('sites', {
  id: text('id').primaryKey(),
  areaId: text('area_id')
    .notNull()
    .references(() => areas.id),
  name: text('name').notNull(),
  type: text('type').$type<SiteType>().notNull(),
  /** Public common area, or a private site whose feed needs approval. */
  access: text('access').$type<SiteAccess>().notNull(),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  contactName: text('contact_name').notNull(),
  contactPhone: text('contact_phone').notNull(),
  /** The site's own evacuation plan. The agent reads only from this. */
  plan: text('plan', { mode: 'json' }).$type<SitePlan>().notNull(),
});

export const centres = sqliteTable('centres', {
  id: text('id').primaryKey(),
  areaId: text('area_id')
    .notNull()
    .references(() => areas.id),
  name: text('name').notNull(),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  note: text('note').notNull().default(''),
});

/** Which evacuation centres a site sends people to, nearest first, and how to get there. */
export const siteCentres = sqliteTable(
  'site_centres',
  {
    siteId: text('site_id')
      .notNull()
      .references(() => sites.id),
    centreId: text('centre_id')
      .notNull()
      .references(() => centres.id),
    rank: integer('rank').notNull(),
    distanceKm: real('distance_km').notNull(),
    route: text('route').notNull(),
    /** Areas the route passes through. An area at EVACUATE blocks the route. */
    via: text('via', { mode: 'json' }).$type<string[]>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.siteId, t.centreId] })],
);

export const devices = sqliteTable('devices', {
  id: text('id').primaryKey(),
  siteId: text('site_id')
    .notNull()
    .references(() => sites.id),
  name: text('name').notNull(),
  hazard: text('hazard').$type<Hazard>().notNull().default('flood'),
  level: text('level').$type<Level>().notNull().default('SAFE'),
  waterCm: real('water_cm'),
  distanceMm: real('distance_mm'),
  lang: text('lang').$type<Lang>().notNull().default('ms'),
  powerOut: integer('power_out', { mode: 'boolean' }).notNull().default(false),
  config: text('config', { mode: 'json' }).$type<KioskConfig>().notNull(),
  /** Last time the physical device posted a reading, in ms. */
  lastSeenAt: integer('last_seen_at'),
  updatedAt: integer('updated_at').notNull(),
});

export const readings = sqliteTable(
  'readings',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    deviceId: text('device_id')
      .notNull()
      .references(() => devices.id),
    t: integer('t').notNull(),
    distanceMm: real('distance_mm'),
    waterCm: real('water_cm'),
    light: real('light'),
    /** The device's level after this reading was applied. */
    level: text('level').$type<Level>().notNull(),
  },
  (t) => [index('readings_device_t').on(t.deviceId, t.t)],
);

/** The record: every level change, hazard change, power cut, reroute and help request. */
export const events = sqliteTable(
  'events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    t: integer('t').notNull(),
    deviceId: text('device_id').references(() => devices.id),
    siteId: text('site_id').references(() => sites.id),
    kind: text('kind').notNull(),
    text: text('text').notNull(),
  },
  (t) => [index('events_t').on(t.t), index('events_device_t').on(t.deviceId, t.t)],
);

/** What people said at a kiosk. Urgent ones make up the rescue list. */
export const notes = sqliteTable(
  'notes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    deviceId: text('device_id')
      .notNull()
      .references(() => devices.id),
    t: integer('t').notNull(),
    text: text('text').notNull(),
    urgent: integer('urgent', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [index('notes_device_t').on(t.deviceId, t.t)],
);

/**
 * Something the dashboard is keeping an eye on at a site: a caution raised by
 * itself at WATCH, an alert waiting for an operator, or a verified warning.
 */
export const flags = sqliteTable(
  'flags',
  {
    id: text('id').primaryKey(),
    siteId: text('site_id')
      .notNull()
      .references(() => sites.id),
    areaId: text('area_id')
      .notNull()
      .references(() => areas.id),
    deviceId: text('device_id')
      .notNull()
      .references(() => devices.id),
    hazard: text('hazard').$type<Hazard>().notNull(),
    reason: text('reason').$type<FlagReason>().notNull(),
    state: text('state').$type<FlagState>().notNull(),
    openedAt: integer('opened_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    /** When an operator verified it and the area was warned. */
    verifiedAt: integer('verified_at'),
    /** When the operator passed it to emergency dispatch, with what they told dispatch. */
    dispatchedAt: integer('dispatched_at'),
    dispatchNote: text('dispatch_note'),
  },
  (t) => [index('flags_state').on(t.state)],
);
