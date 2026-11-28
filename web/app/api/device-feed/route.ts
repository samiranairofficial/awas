import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * The Mosaico camera's latest picture, passed on from the backend the device
 * posts its frames to. Today that is the citizen app on port 3000 (the firmware
 * only looks for port 3000). Set DEVICE_FEED_URL if it lives somewhere else.
 * `?meta=1` gives the picture's time, rotation and detected water line instead.
 */
const SOURCE = process.env.DEVICE_FEED_URL ?? 'http://127.0.0.1:3000/api/frame';

export async function GET(request: NextRequest) {
  const meta = request.nextUrl.searchParams.get('meta');
  try {
    const res = await fetch(meta ? `${SOURCE}?meta=1` : SOURCE, {
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return NextResponse.json({ error: 'No picture from the device yet' }, { status: 404 });

    if (meta) {
      const m = (await res.json()) as {
        t?: number;
        cm?: number | null;
        width?: number;
        height?: number;
        lineY?: number | null;
        config?: { frameRotate?: number };
      };
      return NextResponse.json({
        t: m.t ?? 0,
        cm: m.cm ?? null,
        width: m.width ?? 0,
        height: m.height ?? 0,
        lineY: m.lineY ?? null,
        rotate: m.config?.frameRotate ?? 0,
      });
    }

    if (!(res.headers.get('content-type') ?? '').startsWith('image/')) {
      return NextResponse.json({ error: 'No picture from the device yet' }, { status: 404 });
    }
    return new NextResponse(await res.arrayBuffer(), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'The device camera backend is not answering' }, { status: 502 });
  }
}
