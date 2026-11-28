// Turns the agent's sentences into audio the Mosaico can play from its own speaker.
// Uses the Mac's built-in `say` + `afconvert` (no API key), 16 kHz mono 16-bit PCM.
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Lang } from './flood-data';

const run = promisify(execFile);

export interface Clip {
  seq: number;
  pcm: Buffer;
  text: string;
  lang: Lang;
  t: number;
}

const g = globalThis as unknown as { __speech?: { seq: number; clip: Clip | null; busy: boolean } };
function store() {
  g.__speech ??= { seq: 0, clip: null, busy: false };
  return g.__speech;
}

/** Voices per language; override with SPEECH_VOICE_<LANG> env vars. Unset = default voice. */
function voiceFor(lang: Lang): string | undefined {
  const envKey = `SPEECH_VOICE_${lang.toUpperCase()}`;
  if (process.env[envKey]) return process.env[envKey];
  return { en: 'Samantha', ms: 'Amira', zh: 'Tingting', ta: 'Vani' }[lang];
}

export async function synthesise(text: string, lang: Lang): Promise<Clip | null> {
  const s = store();
  const clean = text.replace(/[*_#`]/g, '').trim().slice(0, 400);
  if (!clean || process.platform !== 'darwin') return null;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'awas-say-'));
  const aiff = path.join(dir, 'clip.aiff');
  const raw = path.join(dir, 'clip.raw');
  try {
    const voice = voiceFor(lang);
    try {
      await run('say', [...(voice ? ['-v', voice] : []), '-o', aiff, clean]);
    } catch {
      // Voice not installed on this Mac (System Settings > Accessibility > Spoken Content > Manage Voices).
      console.warn(`[speech] voice ${voice} missing, using the default voice`);
      await run('say', ['-o', aiff, clean]);
    }
    // 16 kHz, mono, signed 16-bit little-endian, headerless.
    await run('afconvert', ['-f', 'caff', '-d', 'LEI16@16000', '-c', '1', aiff, raw]);
    let pcm = await fs.readFile(raw);
    // CAF has a header; strip everything before the 'data' chunk payload.
    const idx = pcm.indexOf('data');
    if (idx >= 0) pcm = pcm.subarray(idx + 4 + 8 + 4); // chunk type, size (8), edit count (4)
    const clip: Clip = { seq: ++s.seq, pcm, text: clean, lang, t: Date.now() };
    s.clip = clip;
    return clip;
  } catch (err) {
    console.error('[speech] synth failed:', err);
    return null;
  } finally {
    fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export function latestClip(): Clip | null {
  return store().clip;
}
export function speechSeq(): number {
  return store().seq;
}
