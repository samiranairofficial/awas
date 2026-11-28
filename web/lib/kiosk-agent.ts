// Connects each kiosk's state to its running Agora agent: builds the prompt from
// the site's own plan and live state, and makes the agent speak first when
// something changes.

import type { AgentSession } from 'agora-agents';
import {
  EMERGENCY_NUMBERS,
  FLOOD_STEPS,
  LANG_NAMES,
  fireWarningAt,
  floodWarning,
  greeting,
  languageConfirm,
  powerOutMessage,
  type Lang,
} from './flood-data';
import { hasDevice, snapshot, state, type KioskEvent } from './flood-state';

interface Running {
  session: AgentSession;
  agentId: string | null;
}

// One agent session per kiosk. Sessions live in memory only.
const g = globalThis as unknown as { __kioskSessions?: Map<string, Running> };

function sessions(): Map<string, Running> {
  if (!g.__kioskSessions) g.__kioskSessions = new Map();
  return g.__kioskSessions;
}

export function setSession(
  deviceId: string,
  session: AgentSession | null,
  agentId: string | null = null,
) {
  if (session) sessions().set(deviceId, { session, agentId });
  else sessions().delete(deviceId);
}

export function getSession(deviceId: string): AgentSession | null {
  return sessions().get(deviceId)?.session ?? null;
}

/** Which kiosk an agent belongs to, so a stop request can clear the right session. */
export function deviceForAgent(agentId: string): string | null {
  for (const [deviceId, running] of sessions()) {
    if (running.agentId === agentId) return deviceId;
  }
  return null;
}

export function buildPrompt(deviceId: string): string {
  const s = snapshot(deviceId);
  const areaLines = s.areas
    .map((a) => `- ${a.name}${a.home ? ' (this kiosk, live sensor)' : ''}: ${a.level}`)
    .join('\n');
  const centreLines = s.centres
    .map((c) => `- ${c.name}, ${c.distanceKm} km. Route: ${c.route}. ${c.note}`)
    .join('\n');
  const water =
    s.waterCm !== null
      ? `Water height at the sensor: ${s.waterCm} cm (WATCH at ${s.config.watchCm} cm, EVACUATE at ${s.config.evacuateCm} cm).`
      : 'No sensor reading yet.';
  const rise =
    s.risePerMin !== null && s.risePerMin > 0.3
      ? `Rising about ${s.risePerMin} cm per minute.${s.etaMin !== null ? ` At this rate EVACUATE in about ${Math.max(1, Math.round(s.etaMin))} minutes.` : ''}`
      : 'Not rising right now.';
  const centre = s.centre
    ? `Nearest reachable evacuation centre right now: ${s.centre.name} (${s.centre.distanceKm} km). Route: ${s.centre.route}.`
    : 'All evacuation routes are cut off. Tell people to go upstairs to the highest floor and call 999.';
  const urgent = s.notes.filter((n) => n.urgent).slice(0, 5);

  return `You are AWAS (Malay for "beware"), a public flood and fire safety kiosk at ${s.site.name}, in ${s.site.areaName}, in the Klang Valley in Malaysia. People walk up and talk to you by voice.

# Language
Speak ${LANG_NAMES[s.lang]} by default. If a person speaks Bahasa Melayu, English, Mandarin or Tamil, reply in the language they used. Use simple everyday words.

# Voice rules
- This is spoken audio. Keep replies to 1 to 3 short sentences.
- No lists, no markdown, no emojis.
- Lead with the action the person should take.
- If a person mentions someone who cannot walk, an elderly person, a baby, OKU, a sick person, or anyone trapped, say that you have flagged it to the site contact ${s.contact.name}, and tell them what to do now.
- Never invent places, roads, routes or numbers. Use only the facts below, which come from this site's own evacuation plan.
- Emergency numbers: ${EMERGENCY_NUMBERS}.

# Live status (updates automatically)
Active hazard: ${s.hazard === 'fire' ? 'FIRE in the building' : 'FLOOD watch'}.
Flood level at this kiosk: ${s.level}. ${water} ${rise}
Power: ${s.powerOut ? 'OUT. The kiosk runs on battery.' : 'normal'}.

Flood level by area (from each area's kiosks). Use this when someone asks whether there is a flood somewhere:
${areaLines}

${centre}

All evacuation centres for this site (nearest first). A centre is unreachable if its route passes through an area at EVACUATE:
${centreLines}
Places to avoid: ${s.avoidRoads.join('; ')}.

# What to tell people at each flood level
SAFE: ${FLOOD_STEPS.SAFE.join(' ')}
WATCH: ${FLOOD_STEPS.WATCH.join(' ')}
EVACUATE: ${FLOOD_STEPS.EVACUATE.join(' ')}

# Fire
Building: ${s.fire.building}. Exits: ${s.fire.exits} Assembly point: ${s.fire.assembly}. Fire warden: ${s.fire.warden}.
${s.fire.steps.join(' ')}
When the hazard is FIRE, ask people to tell you their name or unit number once they are safe at the assembly point, so the warden can count them.

# Urgent cases already reported
${urgent.length ? urgent.map((n) => `- ${n.text}`).join('\n') : 'None yet.'}

# Data honesty
The place names, centres, roads and contacts are sample data for a demo. If someone asks, say so plainly.`;
}

/** Sends the latest prompt to a kiosk's running agent. Safe to call often. */
export async function refreshPrompt(deviceId: string) {
  const session = getSession(deviceId);
  if (!session) return;
  try {
    await session.update({
      llm: { system_messages: [{ role: 'system', content: buildPrompt(deviceId) }] },
    });
  } catch (err) {
    console.error(`[kiosk ${deviceId}] prompt update failed:`, err);
  }
}

async function say(deviceId: string, text: string, interrupt: boolean) {
  const session = getSession(deviceId);
  if (!session) return;
  try {
    await session.say(text.slice(0, 500), {
      priority: interrupt ? 'INTERRUPT' : 'APPEND',
      interruptable: !interrupt,
    });
  } catch (err) {
    console.error(`[kiosk ${deviceId}] say failed:`, err);
  }
}

/** Makes one kiosk's agent say something now. Does nothing if no agent is running there. */
export function announce(deviceId: string, text: string, interrupt: boolean) {
  return say(deviceId, text, interrupt);
}

const RANK = { SAFE: 0, WATCH: 1, EVACUATE: 2 } as const;

/** Second language for warnings, so a mixed crowd hears both BM and English. */
function secondLang(lang: Lang): Lang {
  return lang === 'en' ? 'ms' : 'en';
}

/** Reacts to state changes: update each kiosk's prompt, then speak first when needed. */
export async function handleEvents(events: KioskEvent[]) {
  if (!events.length) return;

  const byDevice = new Map<string, KioskEvent[]>();
  for (const e of events) {
    if (!hasDevice(e.deviceId)) continue;
    byDevice.set(e.deviceId, [...(byDevice.get(e.deviceId) ?? []), e]);
  }

  await Promise.all(
    [...byDevice].map(async ([deviceId, own]) => {
      // No agent running at this kiosk: nothing to update and nobody to speak.
      if (!getSession(deviceId)) return;
      await refreshPrompt(deviceId);

      const s = state(deviceId);
      const snap = snapshot(deviceId);
      const centreName = snap.centre?.name ?? 'tingkat paling atas rumah anda';

      for (const e of own) {
        switch (e.type) {
          case 'level': {
            if (s.hazard !== 'flood') break;
            const rising = RANK[e.to] > RANK[e.from];
            const eta = snap.etaMin;
            await say(deviceId, floodWarning(s.lang, e.to, centreName, eta), rising);
            if (rising) {
              await say(deviceId, floodWarning(secondLang(s.lang), e.to, centreName, eta), false);
            }
            break;
          }
          case 'hazard':
            if (e.hazard === 'fire') {
              await say(deviceId, fireWarningAt(s.lang, snap.fire), true);
              await say(deviceId, fireWarningAt(secondLang(s.lang), snap.fire), false);
            } else {
              await say(deviceId, greeting(s.lang, s.level, 'flood'), true);
            }
            break;
          case 'power':
            if (e.out) await say(deviceId, powerOutMessage(s.lang), false);
            break;
          case 'presence':
            await say(
              deviceId,
              s.hazard === 'fire'
                ? fireWarningAt(s.lang, snap.fire)
                : greeting(s.lang, s.level, 'flood'),
              false,
            );
            break;
          case 'language':
            await say(deviceId, languageConfirm(e.lang), true);
            break;
          case 'route':
            if (s.hazard === 'flood' && s.level !== 'SAFE') {
              const msg = snap.centre
                ? s.lang === 'ms'
                  ? `Laluan berubah. Pusat pemindahan terdekat yang selamat kini ${snap.centre.name}.`
                  : `Route update. The nearest safe evacuation centre is now ${snap.centre.name}.`
                : s.lang === 'ms'
                  ? 'Semua laluan terputus. Naik ke tingkat paling atas dan hubungi 999.'
                  : 'All routes are cut off. Go to the highest floor and call 999.';
              await say(deviceId, msg, false);
            }
            break;
          default:
            break;
        }
      }
    }),
  );
}

/** Opening line for a kiosk's agent, matching what is happening there right now. */
export function openingLine(deviceId: string): string {
  const s = snapshot(deviceId);
  return s.hazard === 'fire' ? fireWarningAt(s.lang, s.fire) : greeting(s.lang, s.level, 'flood');
}
