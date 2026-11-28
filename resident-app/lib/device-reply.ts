import { FIRE, FIRE_HEADLINE, FLOOD_STEPS, HEADLINE } from './flood-data';
import { snapshot } from './flood-state';
import { speechSeq } from './speech';

const COLORS = { SAFE: '#16a34a', WATCH: '#f59e0b', EVACUATE: '#dc2626' } as const;

/** Compact reply for the Mosaico: what to show on its screen, LEDs and siren.
 *  Kept small and flat so the firmware can parse it without a JSON library. */
export function deviceReply() {
  const s = snapshot();
  const fire = s.hazard === 'fire';
  return {
    level: s.level,
    hazard: s.hazard,
    siren: s.siren,
    powerOut: s.powerOut,
    lang: s.lang,
    waterCm: s.waterCm,
    etaMin: s.etaMin,
    speechSeq: speechSeq(),
    screen: {
      color: fire ? '#ea580c' : COLORS[s.level],
      title: fire ? FIRE_HEADLINE.en : HEADLINE[s.level].en,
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
