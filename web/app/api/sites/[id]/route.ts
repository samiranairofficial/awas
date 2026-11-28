import { NextRequest, NextResponse } from 'next/server';
import { bad } from '@/lib/api';
import { readyFlags as ready } from '@/lib/flags';
import { siteDetail } from '@/lib/site-views';
import { hasSite } from '@/lib/sites';

export const dynamic = 'force-dynamic';

/** One site: status, its own evacuation plan, and its evacuation centres. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await ready();
  const { id } = await params;
  if (!hasSite(id)) return bad(`Unknown site: ${id}`, 404);
  return NextResponse.json(siteDetail(id));
}
