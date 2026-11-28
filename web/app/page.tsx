import type { Metadata } from 'next';
import Link from 'next/link';
import { Camera, Map as MapIcon, PhoneCall, SlidersHorizontal, Smartphone } from 'lucide-react';
import { DeviceBoard } from '@/components/awas/DeviceBoard';
import { Shell } from '@/components/awas/Shell';
import { display, LINE, MUTED, TEAL } from '@/components/awas/theme';

export const metadata: Metadata = {
  title: 'AWAS | Disaster warnings that reach people in time',
  description:
    'AWAS kiosks sense floods and take fire reports, warn people out loud in four languages, and bring in an operator when help is needed.',
};

const DOORS = [
  {
    href: '/dashboard',
    icon: MapIcon,
    title: 'Operator dashboard',
    text: 'Live map of every kiosk and area. Cautions flag themselves; alerts wait to be verified.',
  },
  {
    href: '/resident',
    icon: Smartphone,
    title: 'Resident app',
    text: 'Alerts, what to do, where to go, and a help button, on a phone.',
  },
  {
    href: '/contact',
    icon: PhoneCall,
    title: 'Site contact phone',
    text: 'Rings when a kiosk needs help, lists urgent cases, and joins the call.',
  },
  {
    href: '/sensor',
    icon: Camera,
    title: 'Camera sensor',
    text: 'Reads the water level with a phone camera when there is no distance sensor.',
  },
  {
    href: '/simulator',
    icon: SlidersHorizontal,
    title: 'Simulator',
    text: 'Send readings and fire reports for any kiosk, with no hardware. For the team.',
  },
] as const;

/** The front door: every kiosk and its level, and a way into each screen. */
export default function Home() {
  return (
    <Shell>
      <section className="mb-8">
        <p className={`${display.className} text-sm font-semibold uppercase tracking-[0.25em]`} style={{ color: TEAL }}>
          Flood and fire safety
        </p>
        <h1 className={`${display.className} mt-1 text-4xl font-bold leading-none md:text-5xl`}>
          Warnings that reach people in time.
        </h1>
        <p className="mt-3 max-w-2xl text-base" style={{ color: MUTED }}>
          Each kiosk watches its site, warns people out loud before they ask, and tells them what to
          do using that site&apos;s own evacuation plan.
        </p>
      </section>

      <section aria-labelledby="kiosks-heading" className="mb-10">
        <h2 id="kiosks-heading" className={`${display.className} mb-3 text-xs font-semibold uppercase tracking-[0.2em]`} style={{ color: MUTED }}>
          Kiosks
        </h2>
        <DeviceBoard />
      </section>

      <section aria-labelledby="screens-heading">
        <h2 id="screens-heading" className={`${display.className} mb-3 text-xs font-semibold uppercase tracking-[0.2em]`} style={{ color: MUTED }}>
          Other screens
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {DOORS.map((door) => (
            <li key={door.href}>
              <Link
                href={door.href}
                className="flex h-full flex-col gap-2 rounded-[18px] border bg-white p-5 transition-shadow hover:shadow-md"
                style={{ borderColor: LINE }}
              >
                <door.icon className="h-6 w-6" style={{ color: TEAL }} aria-hidden="true" />
                <span className={`${display.className} text-xl font-bold leading-tight`}>{door.title}</span>
                <span className="text-sm" style={{ color: MUTED }}>{door.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}
