import { NextResponse } from 'next/server';
import { readyFlags as ready } from '@/lib/flags';
import { siteSummaries } from '@/lib/site-views';

export const dynamic = 'force-dynamic';

/** Every site with its current level and hazard. */
export async function GET() {
  await ready();
  return NextResponse.json({ sites: siteSummaries(), sampleData: true });
}
