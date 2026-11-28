'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { LevelBadge } from '@/components/awas/LevelBadge';
import { INK, LINE, MUTED, PAPER, statusOf } from '@/components/awas/theme';
import type { DeviceSummary } from '@/lib/types';

/** Lower case, with accents and punctuation out of the way, so "seri-aman" finds "Seri Aman". */
function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * A search button for the dashboard. It opens a box that finds a kiosk by its
 * place, its area, its district or its kiosk id, and choosing one shows it on
 * the map. Every word typed must match, in any order.
 */
export function KioskSearch({
  devices,
  onPick,
}: {
  /** In the order they should be offered, most urgent first. */
  devices: DeviceSummary[];
  onPick: (device: DeviceSummary) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const matches = useMemo(() => {
    const words = plain(query).split(' ').filter(Boolean);
    if (words.length === 0) return devices;
    return devices.filter((d) => {
      const text = plain(`${d.site.name} ${d.name} ${d.id} ${d.site.areaName} ${d.site.districtName}`);
      return words.every((w) => text.includes(w));
    });
  }, [devices, query]);

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(0);
  };

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const choose = (d: DeviceSummary | undefined) => {
    if (!d) return;
    onPick(d);
    close();
  };

  // The list refreshes every 2 seconds, so the marked row is kept inside it.
  const current = Math.min(active, Math.max(0, matches.length - 1));

  return (
    <div ref={root} className="relative">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg border bg-white px-3.5 py-2 text-sm font-semibold"
          style={{ borderColor: LINE, color: INK }}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          Search kiosks
        </button>
      ) : (
        <>
          <div
            className="flex w-[min(20rem,calc(100vw-2rem))] items-center gap-2 rounded-lg border bg-white px-3 py-2"
            style={{ borderColor: INK }}
          >
            <Search className="h-4 w-4 shrink-0" style={{ color: MUTED }} aria-hidden="true" />
            <input
              ref={input}
              type="text"
              role="combobox"
              aria-label="Search kiosks by place, area, district or kiosk id"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={matches.length > 0 ? `${listId}-${current}` : undefined}
              autoComplete="off"
              placeholder="Place, area, district or kiosk id"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive(Math.min(current + 1, matches.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive(Math.max(current - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  choose(matches[current]);
                } else if (e.key === 'Escape') {
                  close();
                }
              }}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
              style={{ color: INK }}
            />
            <button type="button" onClick={close} aria-label="Close search" className="shrink-0 rounded p-0.5">
              <X className="h-4 w-4" style={{ color: MUTED }} aria-hidden="true" />
            </button>
          </div>

          <div
            className="absolute right-0 z-20 mt-1 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border bg-white shadow-lg"
            style={{ borderColor: LINE }}
          >
            <p className="px-3 pt-2 text-xs" style={{ color: MUTED }} aria-live="polite">
              {matches.length === 0
                ? 'No kiosk matches that.'
                : `${matches.length} ${matches.length === 1 ? 'kiosk' : 'kiosks'}. Press Enter to show the marked one on the map.`}
            </p>
            <ul id={listId} role="listbox" aria-label="Kiosks" className="max-h-80 overflow-y-auto p-1.5">
              {matches.map((d, i) => (
                <li
                  key={d.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === current}
                  onPointerMove={() => setActive(i)}
                  onClick={() => choose(d)}
                  className="flex cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2"
                  style={{ background: i === current ? PAPER : 'transparent' }}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-snug">{d.site.name}</span>
                    <span className="block text-xs" style={{ color: MUTED }}>
                      {d.site.areaName}, {d.site.districtName} · {d.id}
                    </span>
                  </span>
                  <LevelBadge status={statusOf(d.hazard, d.level)} size="sm" />
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
