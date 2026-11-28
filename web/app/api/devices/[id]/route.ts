import { NextRequest, NextResponse } from 'next/server';
import { bad } from '@/lib/api';
import { hasDevice, ready, snapshot, storedReadings } from '@/lib/flood-state';

export const dynamic = 'force-dynamic';

/** One device in full, with its stored readings (newest first) for trends. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await ready();
  const { id } = await params;
  if (!hasDevice(id)) return bad(`Unknown device: ${id}`, 404);

  const asked = Number(new URL(request.url).searchParams.get('readings') ?? 120);
  const limit = Number.isFinite(asked) ? Math.min(500, Math.max(1, Math.round(asked))) : 120;

  return NextResponse.json({
    device: snapshot(id),
    readings: await storedReadings(id, limit),
  });
}
