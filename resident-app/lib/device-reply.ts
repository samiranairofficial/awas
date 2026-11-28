import { FIRE, FIRE_HEADLINE, HEADLINE, UI, floodSteps, type Lang } from './flood-data';
import { snapshot } from './flood-state';
import { speechSeq } from './speech';

const COLORS = { SAFE: '#16a34a', WATCH: '#f59e0b', EVACUATE: '#dc2626' } as const;

/** Compact reply for the Mosaico: what to show on its screen, LEDs and siren.
 *  Kept small and flat so the firmware can parse it without a JSON library. */
export function deviceReply() {
  const s = snapshot();
  const fire = s.hazard === 'fire';
  // The device font has Latin glyphs only: BM and English on screen, others fall back to English.
  const dl: Lang = s.lang === 'ms' ? 'ms' : 'en';
  const u = UI[dl];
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
      title: fire ? FIRE_HEADLINE[dl] : HEADLINE[s.level][dl],
      line: fire
        ? u.stairs
        : s.level === 'EVACUATE' && s.centre
          ? `${u.goTo} ${s.centre.name}`
          : floodSteps(s.level, dl)[0],
      sub: fire
        ? FIRE.assembly
        : s.etaMin !== null
          ? u.evacIn(Math.max(1, Math.round(s.etaMin)))
          : s.waterCm !== null
            ? `${u.water} ${s.waterCm} cm`
            : '',
      night: s.powerOut,
    },
  };
}
