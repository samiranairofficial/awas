import { NextResponse } from 'next/server';
import { areaLevel, ready, summaries } from '@/lib/flood-state';
import { allAreas } from '@/lib/sites';

export const dynamic = 'force-dynamic';

/** Every device with its current level, plus every area's level. */
export async function GET() {
  await ready();
  return NextResponse.json({
    devices: summaries(),
    areas: allAreas().map((a) => ({
      id: a.id,
      name: a.name,
      districtId: a.districtId,
      lat: a.lat,
      lng: a.lng,
      level: areaLevel(a.id),
    })),
    sampleData: true,
  });
}
