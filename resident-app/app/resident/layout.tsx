import type { Metadata, Viewport } from 'next';
import { BRAND } from '@/lib/flood-data';

export const metadata: Metadata = {
  title: `${BRAND} | Flood and fire alerts for your taman`,
  description:
    'Live flood and fire alerts from your neighbourhood kiosk: what to do, where to go, and one tap to ask for help.',
  manifest: '/awas.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: BRAND },
  icons: { icon: '/awas-icon.svg', apple: '/awas-icon-180.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#10292e',
};

export default function ResidentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
