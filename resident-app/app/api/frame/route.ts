import { NextRequest, NextResponse } from 'next/server';
import jpeg from 'jpeg-js';
import { ingestWaterCm, lastFrame, setLastFrame, state } from '@/lib/flood-state';
import { handleEvents } from '@/lib/kiosk-agent';
import { deviceReply } from '@/lib/device-reply';
import { forwardReading } from '@/lib/forward';
import { autoThreshold, findWaterline, rotateRgba, rowToCm, scoreRows } from '@/lib/waterline';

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
  const c = state().config;
  const rot = c.frameRotate === 90 || c.frameRotate === 270 ? c.frameRotate : 0;
  const img = rotateRgba(decoded.data, decoded.width, decoded.height, rot);
  const scores = scoreRows(img.data, img.width, img.height);
  const threshold = c.frameThreshold > 0 ? c.frameThreshold : autoThreshold(scores);
  const lineY = findWaterline(scores, threshold);
  let cm: number | null = null;
  if (lineY !== null && c.frameEmptyY >= 0 && c.frameFullY >= 0) {
    cm = rowToCm(lineY, c.frameEmptyY, c.frameFullY, c.frameFullCm);
  }
  // Store the original JPEG (no re-encode, saves ~300 ms); the page rotates it with CSS.
  setLastFrame({ jpeg: buf, width: img.width, height: img.height, lineY, cm, threshold, t: Date.now() });
  state().lastDeviceAt = Date.now();
  if (cm !== null) {
    const events = ingestWaterCm(Math.round(cm * 10) / 10);
    handleEvents(events).catch((err) => console.error('[frame] events failed:', err));
    forwardReading();
  }
  return NextResponse.json(deviceReply());
}

/** Latest frame (image/jpeg), or its metadata with ?meta=1. For the calibration page. */
export async function GET(request: NextRequest) {
  const f = lastFrame();
  if (request.nextUrl.searchParams.get('meta')) {
    return NextResponse.json(
      f
        ? { width: f.width, height: f.height, lineY: f.lineY, cm: f.cm, threshold: f.threshold, t: f.t, config: state().config }
        : { width: 0, height: 0, lineY: null, cm: null, threshold: 0, t: 0, config: state().config },
    );
  }
  if (!f) return new NextResponse('no frame yet', { status: 404 });
  return new NextResponse(new Uint8Array(f.jpeg), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
}
