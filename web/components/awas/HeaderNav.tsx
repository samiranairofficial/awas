'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { INK, MUTED } from './theme';

const LINKS = [
  { href: '/', label: 'Kiosks' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/resident', label: 'Resident app' },
  { href: '/contact', label: 'Contact phone' },
  { href: '/sensor', label: 'Camera sensor' },
  { href: '/simulator', label: 'Simulator' },
] as const;

/** The links in the header: one for every AWAS screen, with the current one marked. */
export function HeaderNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="AWAS screens" className="order-last -mx-1 w-full overflow-x-auto lg:order-none lg:mx-0 lg:w-auto">
      <ul className="flex items-center gap-1 whitespace-nowrap text-sm font-medium">
        {LINKS.map(({ href, label }) => {
          // A kiosk's own screen is reached from the list of kiosks, so it counts as that link.
          const current =
            href === '/'
              ? pathname === '/' || pathname.startsWith('/kiosk')
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={current ? 'page' : undefined}
                className="block rounded-full px-2.5 py-1 outline-offset-2 transition-colors hover:bg-black/5"
                style={current ? { background: INK, color: '#ffffff' } : { color: MUTED }}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
