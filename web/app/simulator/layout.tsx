import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AWAS simulator',
  description: 'Test tool: send readings and fire reports for any AWAS kiosk without hardware.',
};

export default function SimulatorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
