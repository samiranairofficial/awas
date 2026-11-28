import { NextRequest, NextResponse } from 'next/server';
import { latestClip, speechSeq, synthesise } from '@/lib/speech';
import { state } from '@/lib/flood-state';
import type { Lang } from '@/lib/flood-data';

export const dynamic = 'force-dynamic';

/** Queue a sentence for the Mosaico to speak. Body: { text, lang? } */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const text = String(body.text ?? '');
  const lang = (['ms', 'en', 'zh', 'ta'].includes(body.lang) ? body.lang : state().lang) as Lang;
  const clip = await synthesise(text, lang);
  return NextResponse.json({ ok: !!clip, seq: speechSeq(), bytes: clip?.pcm.length ?? 0 });
}

/** The latest clip as raw 16 kHz mono 16-bit PCM for the device. */
export async function GET() {
  const clip = latestClip();
  if (!clip) return new NextResponse('no clip', { status: 404 });
  return new NextResponse(new Uint8Array(clip.pcm), {
    headers: { 'Content-Type': 'application/octet-stream', 'X-Seq': String(clip.seq), 'Cache-Control': 'no-store' },
  });
}
