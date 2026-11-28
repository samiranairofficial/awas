'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Lock, MapPin, Radio, WifiOff } from 'lucide-react';
import { useLive } from '@/hooks/use-live';
import type { DeviceSummary } from '@/lib/types';
import { LevelBadge } from './LevelBadge';
import { sensorLine, waterLine } from './format';
import { display, INK, LINE, MUTED, SITE_TYPE_LABEL, STATUS_STYLE, statusOf } from './theme';

interface DevicesReply {
  devices: DeviceSummary[];
}

/** Every kiosk with its level right now. Updates on its own. */
export function DeviceBoard() {
  const { data, offline, loading } = useLive<DevicesReply>('/api/devices', 2000);
  // Ticks once a second so "last seen 12 s ago" keeps counting between updates.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (loading && !data) {
    return (
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-busy="true" aria-label="Loading kiosks">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="h-40 animate-pulse rounded-[18px] border bg-white" style={{ borderColor: LINE }} />
        ))}
      </ul>
    );
  }

  if (!data) {
    return (
      <p role="alert" className="rounded-[18px] border bg-white p-5" style={{ borderColor: LINE }}>
        The AWAS server is not answering. Check that it is running, then this list fills in by itself.
      </p>
    );
  }

  if (data.devices.length === 0) {
    return (
      <p className="rounded-[18px] border bg-white p-5" style={{ borderColor: LINE }}>
        No kiosks are registered yet.
      </p>
    );
  }

  return (
    <>
      {offline && (
        <p role="status" className="mb-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-white" style={{ background: INK }}>
          <WifiOff className="h-4 w-4" aria-hidden="true" />
          Lost contact with the server. Showing the last known levels.
        </p>
      )}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {data.devices.map((d) => {
          const status = statusOf(d.hazard, d.level);
          const sensor = sensorLine(d, now);
          return (
            <li
              key={d.id}
              className="flex flex-col gap-3 rounded-[18px] border bg-white p-5"
              style={{ borderColor: LINE, borderLeft: `6px solid ${STATUS_STYLE[status].bg}` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className={`${display.className} text-xl font-bold leading-tight`}>{d.site.name}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm" style={{ color: MUTED }}>
                    <span>{SITE_TYPE_LABEL[d.site.type]}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {d.site.areaName}, {d.site.districtName}
                    </span>
                    {d.site.access === 'private' && (
                      <span className="inline-flex items-center gap-1">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Private site
                      </span>
                    )}
                  </p>
                </div>
                <LevelBadge status={status} />
              </div>

              <p className="text-sm">
                {status === 'FIRE' ? 'Fire reported. People are being told to leave.' : waterLine(d)}
                {d.powerOut ? ' Power is out, running on battery.' : ''}
              </p>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: sensor.ok ? '#0b7a53' : MUTED }}>
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                  {sensor.text}
                </span>
                <span className="flex gap-2">
                  <Link
                    href={`/simulator?device=${encodeURIComponent(d.id)}`}
                    className="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-neutral-50"
                    style={{ borderColor: LINE }}
                  >
                    Simulate
                  </Link>
                  <Link
                    href={`/kiosk/${encodeURIComponent(d.id)}`}
                    className="rounded-lg px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
                    style={{ background: INK }}
                  >
                    Open kiosk
                  </Link>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
