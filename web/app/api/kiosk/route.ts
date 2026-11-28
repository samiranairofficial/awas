import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { bad, resolveDevice } from '@/lib/api';
import { flagEvents } from '@/lib/flags';
import {
  addNote,
  commit,
  forceLevel,
  ingestWaterCm,
  presence,
  requestCall,
  reset,
  setAreaLevel,
  setHazard,
  setLanguage,
  setPower,
  snapshot,
  state,
  updateConfig,
  type KioskEvent,
} from '@/lib/flood-state';
import { handleEvents, refreshPrompt } from '@/lib/kiosk-agent';

export const dynamic = 'force-dynamic';

const Level = z.enum(['SAFE', 'WATCH', 'EVACUATE']);
const Hazard = z.enum(['flood', 'fire']);
const Lang = z.enum(['ms', 'en', 'zh', 'ta']);
const Config = z
  .object({
    emptyMm: z.number().positive(),
    watchCm: z.number().nonnegative(),
    evacuateCm: z.number().positive(),
    darkBelow: z.number().nonnegative(),
  })
  .partial();

/**
 * Controls for one kiosk: the kiosk page, demo keys, the resident app, the
 * contact phone and the simulator. `?device=` picks the kiosk; without it this
 * is the default device.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const found = await resolveDevice(request, body);
  if ('response' in found) return found.response;
  const { deviceId } = found;

  const action = String(body?.action ?? '');
  let events: KioskEvent[] = [];
  let promptStale = false;

  switch (action) {
    case 'level': {
      const level = Level.safeParse(body.level);
      if (!level.success) return bad('level must be SAFE, WATCH or EVACUATE');
      events = forceLevel(deviceId, level.data);
      break;
    }
    case 'water': {
      // Simulated pour: set the water height, or nudge it up or down by `delta` cm.
      const cm = z.number().safeParse(body.cm);
      const delta = z.number().safeParse(body.delta);
      if (!cm.success && !delta.success) return bad('send cm or delta as a number');
      const current = state(deviceId).waterCm ?? 0;
      const target = cm.success ? cm.data : current + (delta.success ? delta.data : 0);
      // Three readings so the three-in-a-row rule passes immediately.
      const now = Date.now();
      for (let i = 0; i < 3; i++) events.push(...ingestWaterCm(deviceId, target, now + i));
      break;
    }
    case 'neighbour':
    case 'area': {
      const level = Level.safeParse(body.level);
      if (!level.success) return bad('level must be SAFE, WATCH or EVACUATE');
      events = setAreaLevel(String(body.area ?? ''), level.data);
      break;
    }
    case 'hazard': {
      const hazard = Hazard.safeParse(body.hazard);
      if (!hazard.success) return bad('hazard must be flood or fire');
      events = setHazard(deviceId, hazard.data);
      break;
    }
    case 'language': {
      const lang = Lang.safeParse(body.lang);
      if (!lang.success) return bad('lang must be ms, en, zh or ta');
      events = setLanguage(deviceId, lang.data);
      break;
    }
    case 'power':
      events = setPower(deviceId, Boolean(body.out));
      break;
    case 'presence':
      events = presence(deviceId);
      break;
    case 'call':
      events = requestCall(deviceId);
      break;
    case 'note': {
      const note = addNote(deviceId, String(body.text ?? ''));
      // Urgent notes go into the agent's prompt so it can refer to them.
      promptStale = Boolean(note?.urgent);
      break;
    }
    case 'config': {
      const config = Config.safeParse(body.config ?? {});
      if (!config.success) return bad('config values must be numbers');
      updateConfig(deviceId, config.data);
      promptStale = true;
      break;
    }
    case 'reset':
      events = reset(deviceId);
      promptStale = true;
      break;
    default:
      return bad('unknown action');
  }

  flagEvents(events);
  await commit();
  if (promptStale) await refreshPrompt(deviceId);
  await handleEvents(events);
  return NextResponse.json(snapshot(deviceId));
}

export async function GET(request: NextRequest) {
  const found = await resolveDevice(request);
  if ('response' in found) return found.response;
  return NextResponse.json(snapshot(found.deviceId));
}
