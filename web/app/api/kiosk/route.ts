import { NextRequest, NextResponse } from 'next/server';
import { LEVELS, type Hazard, type Lang, type Level } from '@/lib/flood-data';
import {
  addNote,
  forceLevel,
  ingestWaterCm,
  presence,
  requestCall,
  reset,
  setHazard,
  setLanguage,
  setNeighbour,
  setPower,
  snapshot,
  state,
  updateConfig,
  type KioskEvent,
} from '@/lib/flood-state';
import { handleEvents, refreshPrompt } from '@/lib/kiosk-agent';

export const dynamic = 'force-dynamic';

const LANGS: Lang[] = ['ms', 'en', 'zh', 'ta'];

/** Controls for the kiosk page, hidden demo keys and the contact phone. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const action = String(body.action ?? '');
  let events: KioskEvent[] = [];

  switch (action) {
    case 'level':
      if (!LEVELS.includes(body.level)) return bad('level must be SAFE, WATCH or EVACUATE');
      events = forceLevel(body.level as Level);
      break;
    case 'water': {
      // Simulated pour: nudge the water height up or down by `delta` cm.
      const current = state().waterCm ?? 0;
      const cm = typeof body.cm === 'number' ? body.cm : current + Number(body.delta ?? 0);
      // Three readings so the three-in-a-row rule passes immediately.
      for (let i = 0; i < 3; i++) events.push(...ingestWaterCm(cm, Date.now() + i));
      break;
    }
    case 'neighbour':
      if (!LEVELS.includes(body.level)) return bad('level must be SAFE, WATCH or EVACUATE');
      events = setNeighbour(String(body.area), body.level as Level);
      break;
    case 'hazard':
      if (body.hazard !== 'flood' && body.hazard !== 'fire') return bad('hazard must be flood or fire');
      events = setHazard(body.hazard as Hazard);
      break;
    case 'language':
      if (!LANGS.includes(body.lang)) return bad('lang must be ms, en, zh or ta');
      events = setLanguage(body.lang as Lang);
      break;
    case 'power':
      events = setPower(Boolean(body.out));
      break;
    case 'presence':
      events = presence();
      break;
    case 'call':
      events = requestCall();
      break;
    case 'note': {
      const note = addNote(String(body.text ?? ''));
      // Urgent notes go into the agent's prompt so it can refer to them.
      if (note?.urgent) await refreshPrompt();
      break;
    }
    case 'config':
      updateConfig(body.config ?? {});
      await refreshPrompt();
      break;
    case 'reset':
      events = reset();
      await refreshPrompt();
      break;
    default:
      return bad('unknown action');
  }

  await handleEvents(events);
  return NextResponse.json(snapshot());
}

export async function GET() {
  return NextResponse.json(snapshot());
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
