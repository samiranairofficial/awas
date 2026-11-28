import { desc } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db/client';
import { events } from '@/lib/db/schema';
import { readyFlags } from '@/lib/flags';
import { commit } from '@/lib/flood-state';
import { siteInfo } from '@/lib/sites';

export const dynamic = 'force-dynamic';

/** The record across every kiosk, newest first. */
export async function GET(request: NextRequest) {
  await readyFlags();
  await commit();
  const asked = Number(new URL(request.url).searchParams.get('limit') ?? 30);
  const limit = Number.isFinite(asked) ? Math.min(200, Math.max(1, Math.round(asked))) : 30;
  const rows = await db().select().from(events).orderBy(desc(events.t), desc(events.id)).limit(limit);
  return NextResponse.json({
    events: rows.map((e) => ({
      id: e.id,
      t: e.t,
      kind: e.kind,
      text: e.text,
      deviceId: e.deviceId,
      siteName: e.siteId ? siteInfo(e.siteId).name : null,
    })),
  });
}
