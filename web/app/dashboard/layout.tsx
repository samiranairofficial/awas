import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AWAS operator dashboard',
  description: 'Live map of every AWAS kiosk and area, with cautions, alerts and warnings.',
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
