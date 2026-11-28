// The AWAS look, taken from the team's design mock: Barlow type, deep teal ink
// on soft paper, and one colour per level. Every AWAS screen reads from here so
// a level looks the same on the kiosk, the dashboard and a phone.

import { Barlow, Barlow_Condensed } from 'next/font/google';
import type { Hazard, Lang, Level } from '@/lib/flood-data';

export const display = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '700'] });
export const body = Barlow({ subsets: ['latin'], weight: ['400', '500', '600'] });

export const INK = '#0f2a2e';
export const INK_SOFT = '#3f5557';
export const MUTED = '#6b7c78';
export const PAPER = '#f2f5f3';
export const LINE = '#c9d4cf';
export const TEAL = '#0e5c63';

/** What a kiosk is telling people right now. Fire outranks the flood level. */
export type Status = Level | 'FIRE';

export function statusOf(hazard: Hazard, level: Level): Status {
  return hazard === 'fire' ? 'FIRE' : level;
}

export const STATUS_STYLE: Record<
  Status,
  { bg: string; fg: string; soft: string; label: Record<Lang, string>; action: string }
> = {
  SAFE: {
    bg: '#0b7a53',
    fg: '#ffffff',
    soft: '#e3f3ec',
    label: { en: 'SAFE', ms: 'SELAMAT', zh: '安全', ta: 'பாதுகாப்பு' },
    action: 'All clear',
  },
  WATCH: {
    bg: '#f2b01e',
    fg: INK,
    soft: '#fdf3d7',
    label: { en: 'WATCH', ms: 'WASPADA', zh: '警戒', ta: 'எச்சரிக்கை' },
    action: 'Get ready',
  },
  EVACUATE: {
    bg: '#b4231a',
    fg: '#ffffff',
    soft: '#f9e1de',
    label: { en: 'EVACUATE', ms: 'PINDAH', zh: '撤离', ta: 'வெளியேறு' },
    action: 'Leave now',
  },
  FIRE: {
    bg: '#c2410c',
    fg: '#ffffff',
    soft: '#fbe6da',
    label: { en: 'FIRE', ms: 'KEBAKARAN', zh: '火灾', ta: 'தீ' },
    action: 'Get out now',
  },
};

export const SITE_TYPE_LABEL = {
  taman: 'Housing area',
  apartment: 'Apartment block',
  office: 'Office tower',
  station: 'Train station',
} as const;
