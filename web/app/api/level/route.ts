import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { bad, resolveDevice } from '@/lib/api';
import { flagEvents } from '@/lib/flags';
import { FIRE_HEADLINE, FLOOD_STEPS, HEADLINE } from '@/lib/flood-data';
import { commit, ingestDevice, snapshot } from '@/lib/flood-state';
import { handleEvents } from '@/lib/kiosk-agent';

export const dynamic = 'force-dynamic';

const COLORS = { SAFE: '#16a34a', WATCH: '#f59e0b', EVACUATE: '#dc2626' } as const;

// One message from a device. Every field is optional, and a field with a value
// of the wrong kind is dropped instead of failing the whole reading: a kiosk
// must keep getting its reply even if one sensor sends rubbish.
const Reading = z.object({
  distance_mm: z.number().optional().catch(undefined),
  water_cm: z.number().optional().catch(undefined),
  level: z.enum(['SAFE', 'WATCH', 'EVACUATE']).optional().catch(undefined),
  light: z.number().optional().catch(undefined),
  pir: z.boolean().optional().catch(undefined),
  touch: z.number().int().optional().catch(undefined),
  button: z.boolean().optional().catch(undefined),
});

/**
 * Compact reply for the Mosaico: what to show on its screen, LEDs and siren.
 * The firmware finds each key by text search, so this stays small and flat and
 * its keys never change.
 */
function deviceReply(deviceId: string) {
  const s = snapshot(deviceId);
  const fire = s.hazard === 'fire';
  return {
    level: s.level,
    hazard: s.hazard,
    siren: s.siren,
    powerOut: s.powerOut,
    lang: s.lang,
    waterCm: s.waterCm,
    etaMin: s.etaMin,
    screen: {
      color: fire ? '#ea580c' : COLORS[s.level],
      title: fire ? FIRE_HEADLINE.en : HEADLINE[s.level].en,
      line: fire
        ? 'Use the stairs, not the lift'
        : s.level === 'EVACUATE' && s.centre
          ? `Go to ${s.centre.name}`
          : FLOOD_STEPS[s.level][0],
      sub: fire
        ? s.fire.assembly
        : s.etaMin !== null
          ? `Evacuate in ~${Math.max(1, Math.round(s.etaMin))} min`
          : s.waterCm !== null
            ? `${s.waterCm} cm`
            : '',
      night: s.powerOut,
    },
  };
}

export async function GET(request: NextRequest) {
  const found = await resolveDevice(request);
  if ('response' in found) return found.response;
  return NextResponse.json(deviceReply(found.deviceId));
}

export async function POST(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return bad('Send a JSON body');
  }
  const parsed = Reading.safeParse(raw);
  if (!parsed.success) return bad('Send a JSON object with the readings');

  const found = await resolveDevice(request, raw);
  if ('response' in found) return found.response;

  const events = ingestDevice(found.deviceId, parsed.data);
  flagEvents(events);
  await commit();
  // Reply to the device straight away; the agent speaks in the background.
  handleEvents(events).catch((err) => console.error('[level] events failed:', err));
  return NextResponse.json(deviceReply(found.deviceId));
}
