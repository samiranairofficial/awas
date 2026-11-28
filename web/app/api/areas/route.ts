import { NextResponse } from 'next/server';
import { readyFlags as ready } from '@/lib/flags';
import { areaSummaries } from '@/lib/site-views';

export const dynamic = 'force-dynamic';

/** Every area with its current level and the sites in it. */
export async function GET() {
  await ready();
  return NextResponse.json({ areas: areaSummaries(), sampleData: true });
}
