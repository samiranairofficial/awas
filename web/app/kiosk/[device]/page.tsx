import type { Metadata } from 'next';
import Link from 'next/link';
import LandingPage from '@/components/LandingPage';
import { Card, Shell } from '@/components/awas/Shell';
import { deviceIds, hasDevice, ready, snapshot } from '@/lib/flood-state';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ device: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { device } = await params;
  await ready();
  return {
    title: hasDevice(device) ? `AWAS kiosk | ${snapshot(device).site.name}` : 'AWAS kiosk',
  };
}

/** The screen that stands beside one device: its level, its steps and its voice agent. */
export default async function KioskPage({ params }: Props) {
  const { device } = await params;
  await ready();

  if (!hasDevice(device)) {
    return (
      <Shell title="Kiosk">
        <Card title="No such kiosk">
          <p>
            There is no kiosk called <b>{device}</b>. Pick one of these:
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {deviceIds().map((id) => (
              <li key={id}>
                <Link href={`/kiosk/${id}`} className="rounded-lg border px-3 py-2 text-sm font-medium underline">
                  {snapshot(id).site.name}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </Shell>
    );
  }

  return <LandingPage deviceId={device} />;
}
