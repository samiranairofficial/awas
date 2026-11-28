import { NextResponse } from 'next/server';
import { closedFlags, openFlags, readyFlags } from '@/lib/flags';

export const dynamic = 'force-dynamic';

/** What needs watching: open flags, most urgent first, and the last few that were closed. */
export async function GET() {
  await readyFlags();
  return NextResponse.json({ flags: openFlags(), closed: await closedFlags(8) });
}
