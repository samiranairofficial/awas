import { NextRequest, NextResponse } from 'next/server';
import jpeg from 'jpeg-js';
import { ingestWaterCm, lastFrame, setLastFrame, state } from '@/lib/flood-state';
import { handleEvents } from '@/lib/kiosk-agent';
import { deviceReply } from '@/lib/device-reply';
import { findWaterline, rowToCm, scoreRows } from '@/lib/waterline';

export const dynamic = 'force-dynamic';

/** The Mosaico camera posts a JPEG of the gauge; we read the water line from it. */
export async function POST(request: NextRequest) {
  const buf = Buffer.from(await request.arrayBuffer());
  if (buf.length < 100) return NextResponse.json({ error: 'empty frame' }, { status: 400 });
  let decoded;
  try {
    decoded = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 64 });
  } catch (err) {
    return NextResponse.json({ error: `bad jpeg: ${err instanceof Error ? err.message : err}` }, { status: 400 });
  }
  const { width, height, data } = decoded;
  const c = state().config;
  const scores = scoreRows(data, width, height);
  const lineY = findWaterline(scores, c.frameThreshold);
  let cm: number | null = null;
  if (lineY !== null && c.frameEmptyY >= 0 && c.frameFullY >= 0) {
    cm = rowToCm(lineY, c.frameEmptyY, c.frameFullY, c.frameFullCm);
  }
  setLastFrame({ jpeg: buf, width, height, lineY, cm, t: Date.now() });
  state().lastDeviceAt = Date.now();
  if (cm !== null) {
    const events = ingestWaterCm(Math.round(cm * 10) / 10);
    handleEvents(events).catch((err) => console.error('[frame] events failed:', err));
  }
  return NextResponse.json(deviceReply());
}

/** Latest frame (image/jpeg), or its metadata with ?meta=1. For the calibration page. */
export async function GET(request: NextRequest) {
  const f = lastFrame();
  if (request.nextUrl.searchParams.get('meta')) {
    return NextResponse.json(
      f
        ? { width: f.width, height: f.height, lineY: f.lineY, cm: f.cm, t: f.t, config: state().config }
        : { width: 0, height: 0, lineY: null, cm: null, t: 0, config: state().config },
    );
  }
  if (!f) return new NextResponse('no frame yet', { status: 404 });
  return new NextResponse(new Uint8Array(f.jpeg), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
}
