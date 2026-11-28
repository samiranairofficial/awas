// Connects kiosk state to the running Agora agent: builds the prompt from live
// state and makes the agent speak first when something changes.

import type { AgentSession } from 'agora-agents';
import {
  AVOID_ROADS,
  CENTRES,
  EMERGENCY_NUMBERS,
  FIRE,
  FLOOD_STEPS,
  KIOSK_LOCATION,
  LANG_NAMES,
  VILLAGE_CONTACT,
  fireWarning,
  floodWarning,
  greeting,
  languageConfirm,
  powerOutMessage,
  type Lang,
} from './flood-data';
import { snapshot, state, type KioskEvent } from './flood-state';
import { synthesise } from './speech';

const g = globalThis as unknown as { __kioskSession?: AgentSession | null };

export function setSession(session: AgentSession | null) {
  g.__kioskSession = session;
}

export function getSession(): AgentSession | null {
  return g.__kioskSession ?? null;
}

export function buildPrompt(): string {
  const s = snapshot();
  const areaLines = s.areas
    .map((a) => `- ${a.name}${a.home ? ' (this kiosk, live sensor)' : ''}: ${a.level}`)
    .join('\n');
  const centreLines = CENTRES.map(
    (c) => `- ${c.name}, ${c.distanceKm} km. Route: ${c.route}. ${c.note}`,
  ).join('\n');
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

  return `You are AWAS (Malay for "beware"), a public flood and fire safety kiosk at ${KIOSK_LOCATION}, in a Klang Valley neighbourhood in Malaysia. Residents walk up and talk to you by voice.

# Language
Speak ${LANG_NAMES[s.lang]} by default. If a resident speaks Bahasa Melayu, English, Mandarin or Tamil, reply in the language they used. Use simple everyday words.

# Voice rules
- This is spoken audio. Keep replies to 1 to 3 short sentences.
- No lists, no markdown, no emojis.
- Lead with the action the person should take.
- If a resident mentions someone who cannot walk, an elderly person, a baby, OKU, a sick person, or anyone trapped, say that you have flagged it to the village contact ${VILLAGE_CONTACT.name}, and tell them what to do now.
- Never invent places, roads or numbers. Use only the facts below.
- Emergency numbers: ${EMERGENCY_NUMBERS}.

# Live status (updates automatically)
Active hazard: ${s.hazard === 'fire' ? 'FIRE in the building' : 'FLOOD watch'}.
Flood level in this taman: ${s.level}. ${water} ${rise}
Power: ${s.powerOut ? 'OUT. The kiosk runs on battery.' : 'normal'}.

Flood level by area (from each taman's kiosk). Use this when someone asks whether there is a flood somewhere:
${areaLines}

${centre}

All evacuation centres (nearest first). A centre is unreachable if its route passes through an area at EVACUATE:
${centreLines}
Roads to avoid: ${AVOID_ROADS.join('; ')}.

# What to tell people at each flood level
SAFE: ${FLOOD_STEPS.SAFE.join(' ')}
WATCH: ${FLOOD_STEPS.WATCH.join(' ')}
EVACUATE: ${FLOOD_STEPS.EVACUATE.join(' ')}

# Fire
Building: ${FIRE.building}. Exits: ${FIRE.exits} Assembly point: ${FIRE.assembly}. Fire warden: ${FIRE.warden}.
${FIRE.steps.join(' ')}
When the hazard is FIRE, ask people to tell you their name or house number once they are safe at the assembly point, so the warden can count them.

# Urgent cases already reported
${urgent.length ? urgent.map((n) => `- ${n.text}`).join('\n') : 'None yet.'}

# Data honesty
The place names, centres, roads and contacts are sample data for a demo. If someone asks, say so plainly.`;
}

/** Sends the latest prompt to the running agent. Safe to call often. */
export async function refreshPrompt() {
  const session = getSession();
  if (!session) return;
  try {
    await session.update({
      llm: { system_messages: [{ role: 'system', content: buildPrompt() }] },
    });
  } catch (err) {
    console.error('[kiosk] prompt update failed:', err);
  }
}

async function say(text: string, interrupt: boolean, lang?: Lang) {
  // The Mosaico plays the warning from its own speaker too (fire-and-forget).
  if (process.env.KIOSK_DEVICE_SPEECH !== 'off') {
    synthesise(text, lang ?? state().lang).catch(() => {});
  }
  const session = getSession();
  if (!session) {
    console.warn('[kiosk] no agent session, skipped:', text.slice(0, 60));
    return;
  }
  try {
    await session.say(text.slice(0, 500), {
      priority: interrupt ? 'INTERRUPT' : 'APPEND',
      interruptable: !interrupt,
    });
  } catch (err) {
    console.error('[kiosk] say failed:', err);
  }
}

const RANK = { SAFE: 0, WATCH: 1, EVACUATE: 2 } as const;

/** Second language for warnings, so a mixed crowd hears both BM and English. */
function secondLang(lang: Lang): Lang {
  return lang === 'en' ? 'ms' : 'en';
}

/** Reacts to state changes: update the prompt, then speak first when needed. */
export async function handleEvents(events: KioskEvent[]) {
  if (!events.length) return;
  await refreshPrompt();

  const s = state();
  const snap = snapshot();
  const centreName = snap.centre?.name ?? 'tingkat paling atas rumah anda';

  for (const e of events) {
    switch (e.type) {
      case 'level': {
        if (s.hazard !== 'flood') break;
        const rising = RANK[e.to] > RANK[e.from];
        const eta = snap.etaMin;
        await say(floodWarning(s.lang, e.to, centreName, eta), rising, s.lang);
        if (rising) await say(floodWarning(secondLang(s.lang), e.to, centreName, eta), false, secondLang(s.lang));
        break;
      }
      case 'hazard':
        if (e.hazard === 'fire') {
          await say(fireWarning(s.lang), true);
          await say(fireWarning(secondLang(s.lang)), false);
        } else {
          await say(greeting(s.lang, s.level, 'flood'), true);
        }
        break;
      case 'power':
        if (e.out) await say(powerOutMessage(s.lang), false);
        break;
      case 'presence':
        await say(greeting(s.lang, s.level, s.hazard), false);
        break;
      case 'language':
        await say(languageConfirm(e.lang), true);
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
          await say(msg, false);
        }
        break;
      default:
        break;
    }
  }
}
