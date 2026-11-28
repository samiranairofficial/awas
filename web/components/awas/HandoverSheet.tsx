'use client';

import { useEffect, useRef, useState } from 'react';
import { PhoneForwarded, X } from 'lucide-react';
import { waterLine } from './format';
import { display, INK, LINE, MUTED } from './theme';
import type { DeviceSummary, Flag } from '@/lib/types';

const NOTE_MAX = 1000;

const time = (t: number | null) =>
  t ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'not recorded';

function raisedBy(flag: Flag): string {
  if (flag.reason === 'fire') return 'Fire reported at the kiosk';
  if (flag.reason === 'help') return 'Help button pressed at the kiosk';
  return 'Water sensor reached the evacuate line';
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 border-b py-2 last:border-b-0" style={{ borderColor: LINE }}>
      <dt className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
        {label}
      </dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/**
 * What the operator reads out to emergency dispatch, filled in from the flag
 * and the site's own record. Confirming records the handover. Nothing is dialled.
 */
export function HandoverSheet({
  flag,
  device,
  busy,
  onConfirm,
  onClose,
}: {
  flag: Flag;
  /** The kiosk that raised the flag, for the level and water height right now. */
  device: DeviceSummary | undefined;
  busy: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('');
  const done = flag.dispatchedAt !== null;

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const { handover } = flag;
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="handover-title"
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-[18px] p-0 backdrop:bg-black/50"
      style={{ color: INK }}
    >
      <div className="flex items-start justify-between gap-3 border-b px-5 py-4" style={{ borderColor: LINE }}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: MUTED }}>
            Handover sheet for dispatch
          </p>
          <h2 id="handover-title" className={`${display.className} text-2xl font-bold leading-tight`}>
            {flag.hazard === 'fire' ? 'Fire' : 'Flood'} at {flag.siteName}
          </h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="px-5 py-3">
        <dl>
          <Row label="Place">
            {flag.siteName}
            <br />
            {flag.areaName}, {flag.districtName}
          </Row>
          <Row label="Raised by">{raisedBy(flag)}</Row>
          <Row label="Right now">
            Level {flag.level}. {device ? waterLine(device) : 'No reading from the kiosk.'}
          </Row>
          <Row label="Times">
            Opened {time(flag.openedAt)} · Verified {time(flag.verifiedAt)}
          </Row>
          <Row label="Assembly point">{handover.assembly}</Row>
          <Row label="Evacuation centre">
            {handover.centre ? (
              <>
                {handover.centre.name} · {handover.centre.distanceKm} km
                <br />
                <span style={{ color: MUTED }}>{handover.centre.route}</span>
              </>
            ) : (
              'No centre with a clear route right now.'
            )}
          </Row>
          <Row label="Site contact">
            {handover.contact.name} · {handover.contact.phone}
          </Row>
        </dl>

        {done ? (
          <div className="mt-3 rounded-xl border p-3" style={{ borderColor: LINE }}>
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
              Passed to dispatch at {time(flag.dispatchedAt)}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{flag.dispatchNote ?? 'No note was left.'}</p>
          </div>
        ) : (
          <label className="mt-3 block">
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
              Your note for dispatch
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={NOTE_MAX}
              rows={3}
              placeholder="People at risk, anyone trapped or hurt, what the caller said."
              className="mt-1 w-full rounded-xl border p-3 text-sm"
              style={{ borderColor: LINE }}
            />
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4" style={{ borderColor: LINE }}>
        <p className="min-w-0 flex-1 text-xs" style={{ color: MUTED }}>
          {done
            ? 'Sample data. The warning stays live until you resolve it.'
            : 'Sample data. Call dispatch yourself, then confirm. This records the handover and does not dial anyone.'}
        </p>
        {done ? (
          <button type="button" onClick={onClose} className="rounded-lg border px-3.5 py-2 text-sm font-semibold" style={{ borderColor: LINE }}>
            Close
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(note)}
            className="inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            style={{ background: INK }}
          >
            <PhoneForwarded className="h-4 w-4" aria-hidden="true" />
            Confirm handover
          </button>
        )}
      </div>
    </dialog>
  );
}
