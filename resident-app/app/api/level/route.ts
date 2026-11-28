import { NextRequest, NextResponse } from 'next/server';
import { ingestDevice, type DeviceReading } from '@/lib/flood-state';
import { handleEvents } from '@/lib/kiosk-agent';
import { deviceReply } from '@/lib/device-reply';
import { forwardReading } from '@/lib/forward';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(deviceReply());
}

export async function POST(request: NextRequest) {
  let body: DeviceReading = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send a JSON body' }, { status: 400 });
  }
  const events = ingestDevice(body);
  // Reply to the device straight away; the agent speaks in the background.
  handleEvents(events).catch((err) => console.error('[level] events failed:', err));
  forwardReading({ light: body.light, pir: body.pir, button: body.button });
  return NextResponse.json(deviceReply());
}
