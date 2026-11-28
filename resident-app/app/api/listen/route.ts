import { NextRequest, NextResponse } from 'next/server';
import { addNote, state } from '@/lib/flood-state';
import { getSession, refreshPrompt } from '@/lib/kiosk-agent';
import { synthesise } from '@/lib/speech';
import type { Lang } from '@/lib/flood-data';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const dynamic = 'force-dynamic';

const DG_LANG: Record<string, Lang> = { ms: 'ms', en: 'en', zh: 'zh', 'zh-CN': 'zh', 'zh-TW': 'zh', ta: 'ta', malay: 'ms', english: 'en', chinese: 'zh', tamil: 'ta' };

/** Wrap raw 16 kHz mono 16-bit PCM in a WAV header. */
function toWav(pcm: Buffer): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24); h.writeUInt32LE(32000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/**
 * Speech to text. NEXT_STT_PROVIDER: deepgram (default), openai, or openrouter
 * (both OpenAI-compatible /audio/transcriptions). NEXT_STT_MODEL overrides the model.
 */
async function transcribe(pcm: Buffer, key: string): Promise<{ text: string; lang?: string }> {
  const provider = (process.env.NEXT_STT_PROVIDER ?? 'local').toLowerCase();
  if (provider === 'local') {
    // Open-source Whisper on this machine (scripts/stt.py, faster-whisper). No key, works offline.
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'awas-stt-'));
    const wav = path.join(dir, 'clip.wav');
    try {
      await fs.writeFile(wav, toWav(pcm));
      const { stdout } = await run('python3', [path.join(process.cwd(), 'scripts', 'stt.py'), wav], { timeout: 60_000, env: { ...process.env, STT_MODEL: process.env.NEXT_STT_MODEL ?? 'small' } });
      const data = JSON.parse(stdout.trim().split('\n').pop() ?? '{}');
      return { text: data.text ?? '', lang: data.language };
    } finally {
      fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  }
  if (provider === 'deepgram') {
    const url = 'https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&detect_language=true&encoding=linear16&sample_rate=16000&channels=1';
    const res = await fetch(url, { method: 'POST', headers: { Authorization: `Token ${key}`, 'Content-Type': 'application/octet-stream' }, body: new Uint8Array(pcm) });
    if (!res.ok) throw new Error(`Deepgram ${res.status}: ${(await res.text()).slice(0, 120)}`);
    const data = await res.json();
    const ch = data?.results?.channels?.[0];
    return { text: ch?.alternatives?.[0]?.transcript ?? '', lang: ch?.detected_language };
  }
  const base = provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : (process.env.NEXT_STT_BASE_URL ?? 'https://api.openai.com/v1');
  const model = process.env.NEXT_STT_MODEL ?? (provider === 'openrouter' ? 'openai/whisper-1' : 'whisper-1');
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(toWav(pcm))], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', model);
  form.append('response_format', 'verbose_json');
  const res = await fetch(`${base}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form });
  if (!res.ok) throw new Error(`${provider} ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const data = await res.json();
  return { text: data?.text ?? '', lang: data?.language };
}

/**
 * Push-to-talk from the Mosaico: raw 16 kHz mono 16-bit PCM in the body.
 * Deepgram turns it into text, the Agora agent answers, and the answer is
 * spoken by the device (the kiosk page forwards the agent's turn to /api/speech).
 */
export async function POST(request: NextRequest) {
  const pcm = Buffer.from(await request.arrayBuffer());
  if (pcm.length < 16000) return NextResponse.json({ error: 'too short' }, { status: 400 });
  const provider = (process.env.NEXT_STT_PROVIDER ?? 'local').toLowerCase();
  const key = process.env.NEXT_STT_API_KEY ?? '';
  if (provider !== 'local' && !key) {
    await synthesise('Maaf, saya belum boleh mendengar. Sila guna telefon di sebelah.', 'ms');
    return NextResponse.json({ error: 'NEXT_STT_API_KEY not set' }, { status: 503 });
  }
  let text = '';
  let lang: Lang = state().lang;
  try {
    const r = await transcribe(pcm, key);
    text = r.text;
    if (r.lang && DG_LANG[r.lang]) lang = DG_LANG[r.lang];
  } catch (err) {
    console.error('[listen] transcription failed:', err);
    await synthesise('Maaf, saya tidak dengar dengan jelas. Sila cuba lagi.', 'ms');
    return NextResponse.json({ error: String(err) }, { status: 502 });
  }
  console.log('[listen] heard:', text, `(${lang})`);
  if (!text.trim()) {
    await synthesise(lang === 'ms' ? 'Maaf, saya tidak dengar. Sila cuba lagi.' : 'Sorry, I did not catch that. Please try again.', lang);
    return NextResponse.json({ text: '', lang });
  }
  const note = addNote(text);
  if (note?.urgent) await refreshPrompt();

  const session = getSession();
  if (session) {
    // The agent answers out loud in the channel; the kiosk page forwards its words to the device speaker.
    await session.think(`The resident at the kiosk said: "${text}". Reply to them in ${lang === 'ms' ? 'Bahasa Melayu' : lang === 'zh' ? 'Mandarin' : lang === 'ta' ? 'Tamil' : 'English'}, briefly.`, { interruptable: true });
  } else {
    await synthesise(lang === 'ms' ? 'Saya dengar anda, tetapi ejen suara belum bersambung.' : 'I heard you, but the voice agent is not connected yet.', lang);
  }
  return NextResponse.json({ text, lang, agent: !!session });
}
