import { NextRequest, NextResponse } from 'next/server';
import { FIRE, FLOOD_STEPS } from '@/lib/flood-data';
import { ingestDevice, snapshot, type DeviceReading } from '@/lib/flood-state';
import { handleEvents } from '@/lib/kiosk-agent';

export const dynamic = 'force-dynamic';

const COLORS = { SAFE: '#16a34a', WATCH: '#f59e0b', EVACUATE: '#dc2626' } as const;

/** Compact reply for the Mosaico: what to show on its screen, LEDs and siren. */
function deviceReply() {
  const s = snapshot();
  const fire = s.hazard === 'fire';
  return {
    ...s,
    screen: {
      color: fire ? '#ea580c' : COLORS[s.level],
      title: fire ? 'FIRE' : s.level,
      line: fire
        ? 'Use the stairs, not the lift'
        : s.level === 'EVACUATE' && s.centre
          ? `Go to ${s.centre.name}`
          : FLOOD_STEPS[s.level][0],
      sub: fire
        ? FIRE.assembly
        : s.etaMin !== null
          ? `Evacuate in ~${Math.max(1, Math.round(s.etaMin))} min`
          : s.waterCm !== null
            ? `${s.waterCm} cm`
            : '',
      night: s.powerOut,
    },
  };
}

export async function GET() {
  return NextResponse.json(deviceReply());
}

export async function POST(request: NextRequest) {
  let body: DeviceReading = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send a JSON body' }, { status: 400 });
  }
  const events = ingestDevice(body);
  // Reply to the device straight away; the agent speaks in the background.
  handleEvents(events).catch((err) => console.error('[level] events failed:', err));
  return NextResponse.json(deviceReply());
}
