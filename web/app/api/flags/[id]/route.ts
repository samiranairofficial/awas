import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { bad } from '@/lib/api';
import { actOnFlag, readyFlags } from '@/lib/flags';
import { commit } from '@/lib/flood-state';

export const dynamic = 'force-dynamic';

const Body = z.object({ action: z.enum(['verify', 'dismiss', 'clear']) });

/** An operator's decision on a flag: verify (warn the area), dismiss, or clear a warning. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  await readyFlags();
  const { id } = await params;
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return bad('action must be verify, dismiss or clear');

  const result = await actOnFlag(id, parsed.data.action);
  await commit();
  if ('error' in result) return bad(result.error, result.status);
  return NextResponse.json(result);
}
