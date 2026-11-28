import { NextResponse } from 'next/server';
import { readyFlags } from '@/lib/flags';
import { summaries } from '@/lib/flood-state';
import { areaSummaries } from '@/lib/site-views';

export const dynamic = 'force-dynamic';

/** Every device with its current level, plus every area's level and warning. */
export async function GET() {
  await readyFlags();
  return NextResponse.json({ devices: summaries(), areas: areaSummaries(), sampleData: true });
}
