// SAMPLE DATA. Every place, centre, road and contact below is made up and set
// in the Klang Valley only so the map has somewhere to show it. In a real
// deployment, evacuation centres (PPS) come from JKM's public list, and each
// site's management supplies its own evacuation plan.

import {
  AVOID_ROADS,
  CENTRES as HOME_CENTRES,
  FIRE,
  FIRE_STEPS_MS,
  KIOSK_LOCATION,
  VILLAGE_CONTACT,
  fireWarning,
} from './flood-data';
import { DEFAULT_DEVICE_ID } from './constants';
import type { SiteAccess, SitePlan, SiteType } from './types';

export { DEFAULT_DEVICE_ID };

export const SAMPLE_DISTRICTS = [
  { id: 'petaling', name: 'Petaling' },
  { id: 'klang', name: 'Klang' },
  { id: 'hulu-langat', name: 'Hulu Langat' },
];

export const SAMPLE_AREAS = [
  // Petaling. The first four are the tamans from the prototype.
  { id: 'seri-aman', districtId: 'petaling', name: 'Taman Seri Aman', lat: 3.0245, lng: 101.5365, sort: 0 },
  { id: 'mutiara', districtId: 'petaling', name: 'Taman Mutiara', lat: 3.0335, lng: 101.534, sort: 1 },
  { id: 'sungai-jernih', districtId: 'petaling', name: 'Taman Sungai Jernih', lat: 3.018, lng: 101.545, sort: 2 },
  { id: 'bukit-indah', districtId: 'petaling', name: 'Taman Bukit Permai', lat: 3.04, lng: 101.55, sort: 3 },
  // Klang.
  { id: 'kenanga-bandar', districtId: 'klang', name: 'Pusat Bandar Kenanga', lat: 3.044, lng: 101.447, sort: 0 },
  { id: 'kenanga-stesen', districtId: 'klang', name: 'Kawasan Stesen Kenanga', lat: 3.0432, lng: 101.4498, sort: 1 },
  { id: 'kenanga-hilir', districtId: 'klang', name: 'Kampung Kenanga Hilir', lat: 3.036, lng: 101.44, sort: 2 },
  { id: 'kenanga-bukit', districtId: 'klang', name: 'Taman Bukit Kenanga', lat: 3.061, lng: 101.448, sort: 3 },
  // Hulu Langat. The real Mosaico stands here; every other kiosk is simulated.
  { id: 'seroja-hulu', districtId: 'hulu-langat', name: 'Kampung Seroja Hulu', lat: 3.113, lng: 101.816, sort: 0 },
  { id: 'seroja-pekan', districtId: 'hulu-langat', name: 'Pekan Seroja', lat: 3.1065, lng: 101.8105, sort: 1 },
  { id: 'seroja-tebing', districtId: 'hulu-langat', name: 'Kampung Tebing Seroja', lat: 3.1195, lng: 101.8225, sort: 2 },
  { id: 'seroja-bukit', districtId: 'hulu-langat', name: 'Taman Bukit Seroja', lat: 3.101, lng: 101.825, sort: 3 },
];

export const SAMPLE_CENTRES = [
  { id: 'sk-seri-aman', areaId: 'seri-aman', lat: 3.0262, lng: 101.5381 },
  { id: 'dewan-mutiara', areaId: 'mutiara', lat: 3.0341, lng: 101.5352 },
  { id: 'smk-bukit-permai', areaId: 'bukit-indah', lat: 3.0408, lng: 101.5512 },
].map((c) => {
  const home = HOME_CENTRES.find((h) => h.id === c.id)!;
  return { ...c, name: home.name, note: home.note };
}).concat([
  {
    id: 'dewan-kenanga',
    areaId: 'kenanga-bandar',
    lat: 3.0421,
    lng: 101.4462,
    name: 'Dewan Orang Ramai Kenanga',
    note: 'Beside the town field. Only usable while Pusat Bandar Kenanga is not at EVACUATE.',
  },
  {
    id: 'smk-bukit-kenanga',
    areaId: 'kenanga-bukit',
    lat: 3.0618,
    lng: 101.4491,
    name: 'SMK Bukit Kenanga (hall, on high ground)',
    note: 'Highest ground in the district. Use when the town centre is cut off.',
  },
  {
    id: 'sk-seroja-hulu',
    areaId: 'seroja-hulu',
    lat: 3.1142,
    lng: 101.8171,
    name: 'Dewan SK Seroja Hulu',
    note: 'Low ground beside the river. Only usable while Kampung Seroja Hulu is not at EVACUATE.',
  },
  {
    id: 'dewan-pekan-seroja',
    areaId: 'seroja-pekan',
    lat: 3.1058,
    lng: 101.8098,
    name: 'Dewan Orang Ramai Pekan Seroja',
    note: 'Route crosses the river bridge into Pekan Seroja.',
  },
  {
    id: 'smk-bukit-seroja',
    areaId: 'seroja-bukit',
    lat: 3.1004,
    lng: 101.8259,
    name: 'SMK Bukit Seroja (hall, on high ground)',
    note: 'Highest ground in the district. Use when the nearer centres are cut off.',
  },
]);

const GENERIC_FIRE_STEPS = FIRE.steps;

const STATION_FIRE_STEPS = [
  'Leave the platform now by the nearest exit. Do not go back for belongings.',
  'Never go onto the tracks.',
  'Use the stairs. Do not use the lift or escalator.',
  'Stay low under smoke.',
  'Go to the assembly point and wait for station staff.',
  'If trapped: move away from the smoke, signal to staff, call 999 or 994.',
];

const STATION_FIRE_STEPS_MS = [
  'Tinggalkan platform sekarang melalui pintu keluar terdekat. Jangan patah balik ambil barang.',
  'Jangan sekali-kali turun ke landasan.',
  'Guna tangga. Jangan guna lif atau eskalator.',
  'Tunduk rendah di bawah asap.',
  'Pergi ke tempat berkumpul dan tunggu kakitangan stesen.',
  'Jika terperangkap: jauhi asap, beri isyarat kepada kakitangan, hubungi 999 atau 994.',
];

interface SampleSite {
  id: string;
  areaId: string;
  name: string;
  type: SiteType;
  access: SiteAccess;
  lat: number;
  lng: number;
  contactName: string;
  contactPhone: string;
  plan: SitePlan;
  /** Nearest first. */
  centres: { centreId: string; distanceKm: number; route: string; via: string[] }[];
}

export const SAMPLE_SITES: SampleSite[] = [
  {
    // The first prototype's site. Its plan is taken from flood-data.ts unchanged.
    id: 'dewan-seri-aman',
    areaId: 'seri-aman',
    name: KIOSK_LOCATION,
    type: 'taman',
    access: 'public',
    lat: 3.0245,
    lng: 101.5365,
    contactName: VILLAGE_CONTACT.name,
    contactPhone: VILLAGE_CONTACT.phone,
    plan: {
      fire: {
        building: FIRE.building,
        exits: FIRE.exits,
        assembly: FIRE.assembly,
        warden: FIRE.warden,
        steps: FIRE.steps,
        stepsMs: FIRE_STEPS_MS,
        spoken: {
          ms: fireWarning('ms'),
          en: fireWarning('en'),
          zh: fireWarning('zh'),
          ta: fireWarning('ta'),
        },
      },
      avoidRoads: AVOID_ROADS,
    },
    centres: HOME_CENTRES.map((c) => ({
      centreId: c.id,
      distanceKm: c.distanceKm,
      route: c.route,
      via: c.via,
    })),
  },
  {
    id: 'pangsapuri-mutiara',
    areaId: 'mutiara',
    name: 'Pangsapuri Mutiara, Blok B',
    type: 'apartment',
    access: 'private',
    lat: 3.0329,
    lng: 101.5333,
    contactName: 'Puan Aishah (building manager, sample)',
    contactPhone: '012-000 0001 (sample)',
    plan: {
      fire: {
        building: 'Pangsapuri Mutiara, Blok B (12 floors)',
        exits: 'Staircase 1 is beside the lifts. Staircase 2 is at the far end of the corridor.',
        assembly: 'The badminton court beside the guardhouse',
        warden: 'Encik Kumar (floor warden, sample)',
        steps: GENERIC_FIRE_STEPS,
        stepsMs: FIRE_STEPS_MS,
      },
      avoidRoads: ['Basement car park ramp (floods first)', 'Jalan Mutiara 2 river bridge when the river is high'],
    },
    centres: [
      {
        centreId: 'dewan-mutiara',
        distanceKm: 0.4,
        route: 'Out of the main gate, left on Jalan Mutiara 2, hall is on the right before the bridge',
        via: ['mutiara'],
      },
      {
        centreId: 'smk-bukit-permai',
        distanceKm: 1.9,
        route: 'Out of the main gate, right on Jalan Mutiara 1, uphill on Jalan Bukit Permai 1',
        via: ['bukit-indah'],
      },
    ],
  },
  {
    // A second site in Taman Mutiara, so one area has more than one kiosk.
    id: 'surau-mutiara',
    areaId: 'mutiara',
    name: 'Surau Taman Mutiara',
    type: 'taman',
    access: 'public',
    lat: 3.0346,
    lng: 101.5361,
    contactName: 'Encik Rahim (surau committee, sample)',
    contactPhone: '012-000 0005 (sample)',
    plan: {
      fire: {
        building: 'Surau Taman Mutiara (1 floor)',
        exits: 'The main door faces the road. The side door opens onto the car park.',
        assembly: 'The playground across the road from the surau',
        warden: 'Encik Rahim (surau committee, sample)',
        steps: GENERIC_FIRE_STEPS,
        stepsMs: FIRE_STEPS_MS,
      },
      avoidRoads: ['Jalan Mutiara 2 river bridge when the river is high'],
    },
    centres: [
      {
        centreId: 'dewan-mutiara',
        distanceKm: 0.2,
        route: 'Left out of the surau gate on Jalan Mutiara 2, hall is on the left before the bridge',
        via: ['mutiara'],
      },
      {
        centreId: 'smk-bukit-permai',
        distanceKm: 1.8,
        route: 'Right out of the surau gate, Jalan Mutiara 1, uphill on Jalan Bukit Permai 1',
        via: ['bukit-indah'],
      },
    ],
  },
  {
    id: 'menara-kenanga',
    areaId: 'kenanga-bandar',
    name: 'Menara Kenanga',
    type: 'office',
    access: 'private',
    lat: 3.0444,
    lng: 101.4474,
    contactName: 'Encik Farid (building management, sample)',
    contactPhone: '012-000 0002 (sample)',
    plan: {
      fire: {
        building: 'Menara Kenanga (18 floors)',
        exits: 'Staircase A is beside the lift lobby. Staircase B is at the end of the east corridor.',
        assembly: 'The open plaza in front of the main lobby',
        warden: 'Cik Mei Ling (fire warden, sample)',
        steps: GENERIC_FIRE_STEPS,
        stepsMs: FIRE_STEPS_MS,
      },
      avoidRoads: ['Basement car park levels B1 and B2', 'Jalan Kenanga 3 underpass (floods first)'],
    },
    centres: [
      {
        centreId: 'dewan-kenanga',
        distanceKm: 0.5,
        route: 'Out of the main lobby, south on Jalan Kenanga 1, hall is beside the town field',
        via: ['kenanga-bandar'],
      },
      {
        centreId: 'smk-bukit-kenanga',
        distanceKm: 2.0,
        route: 'North on Jalan Kenanga 1, uphill on Jalan Bukit Kenanga. Avoid the Jalan Kenanga 3 underpass',
        via: ['kenanga-bukit'],
      },
    ],
  },
  {
    id: 'stesen-kenanga',
    areaId: 'kenanga-stesen',
    name: 'Stesen Komuter Kenanga',
    type: 'station',
    access: 'public',
    lat: 3.0432,
    lng: 101.4498,
    contactName: 'Puan Siti (station master, sample)',
    contactPhone: '012-000 0003 (sample)',
    plan: {
      fire: {
        building: 'Stesen Komuter Kenanga (2 platforms, 1 concourse)',
        exits: 'Exit A leads to the bus bay. Exit B leads over the footbridge to the car park.',
        assembly: 'The bus bay outside Exit A',
        warden: 'Station master on duty (sample)',
        steps: STATION_FIRE_STEPS,
        stepsMs: STATION_FIRE_STEPS_MS,
      },
      avoidRoads: ['Pedestrian subway under the tracks (floods first)'],
    },
    centres: [
      {
        centreId: 'dewan-kenanga',
        distanceKm: 0.9,
        route: 'Leave by Exit A, follow Jalan Stesen to Jalan Kenanga 1, hall is beside the town field',
        via: ['kenanga-stesen', 'kenanga-bandar'],
      },
      {
        centreId: 'smk-bukit-kenanga',
        distanceKm: 2.4,
        route: 'Leave by Exit B over the footbridge, north on Jalan Kenanga 1, uphill on Jalan Bukit Kenanga',
        via: ['kenanga-bukit'],
      },
    ],
  },
  {
    // Where the real Mosaico stands. The working prototype for the whole system.
    id: 'dewan-seroja-hulu',
    areaId: 'seroja-hulu',
    name: 'Dewan Orang Ramai Kampung Seroja Hulu',
    type: 'taman',
    access: 'public',
    lat: 3.113,
    lng: 101.816,
    contactName: 'Encik Zainal (village head, sample)',
    contactPhone: '012-000 0004 (sample)',
    plan: {
      fire: {
        building: 'Dewan Orang Ramai Kampung Seroja Hulu (2 floors)',
        exits: 'Staircase A is beside the main door. Staircase B is at the back, next to the kitchen.',
        assembly: 'The football field beside the hall',
        warden: 'Encik Hafiz (fire warden, sample)',
        steps: GENERIC_FIRE_STEPS,
        stepsMs: FIRE_STEPS_MS,
      },
      avoidRoads: [
        'Low river bridge on Jalan Seroja 2 (floods first)',
        'Riverside road through Kampung Tebing Seroja',
      ],
    },
    centres: [
      {
        centreId: 'sk-seroja-hulu',
        distanceKm: 0.5,
        route: 'Jalan Seroja 1 towards the river, the school gate is on the right',
        via: ['seroja-hulu'],
      },
      {
        centreId: 'dewan-pekan-seroja',
        distanceKm: 1.6,
        route: 'Jalan Seroja 1 south, cross the main bridge into Pekan Seroja, hall is beside the market',
        via: ['seroja-pekan'],
      },
      {
        centreId: 'smk-bukit-seroja',
        distanceKm: 2.8,
        route: 'Jalan Seroja 3 east, uphill on Jalan Bukit Seroja. Avoid the low bridge on Jalan Seroja 2',
        via: ['seroja-bukit'],
      },
    ],
  },
];

export const SAMPLE_DEVICES = [
  // The real Mosaico posts without a device id, so it is always this one.
  { id: DEFAULT_DEVICE_ID, siteId: 'dewan-seroja-hulu', name: 'Hulu Langat kiosk (live device)' },
  { id: 'kiosk-2', siteId: 'pangsapuri-mutiara', name: 'Pangsapuri Mutiara lobby kiosk' },
  { id: 'kiosk-3', siteId: 'menara-kenanga', name: 'Menara Kenanga lobby kiosk' },
  { id: 'kiosk-4', siteId: 'stesen-kenanga', name: 'Stesen Kenanga concourse kiosk' },
  { id: 'kiosk-5', siteId: 'dewan-seri-aman', name: 'Dewan Seri Aman kiosk' },
  { id: 'kiosk-6', siteId: 'surau-mutiara', name: 'Surau Taman Mutiara kiosk' },
];
