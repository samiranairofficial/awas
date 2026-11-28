'use client';

import { useEffect, useRef, useState } from 'react';
import type { IAgoraRTCClient, IMicrophoneAudioTrack } from 'agora-rtc-sdk-ng';
import type { KioskSnapshot } from '@/lib/flood-state';
import { kioskUrl, useDeviceParam } from '@/components/DeviceContext';
import { Header } from '@/components/awas/Shell';

const COLORS = { SAFE: '#15803d', WATCH: '#d97706', EVACUATE: '#dc2626' } as const;

/** Simple two-tone ring with Web Audio. Browsers allow it after one tap ("Arm"). */
function useRinger() {
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const arm = () => {
    ctxRef.current ??= new AudioContext();
    ctxRef.current.resume();
  };
  const beep = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    [880, 660].forEach((f, i) => {
      const o = ctx.createOscillator();
      const gain = ctx.createGain();
      o.frequency.value = f;
      gain.gain.value = 0.2;
      o.connect(gain).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.25);
      o.stop(ctx.currentTime + i * 0.25 + 0.2);
    });
  };
  const start = () => {
    if (timerRef.current) return;
    beep();
    timerRef.current = setInterval(beep, 1200);
    navigator.vibrate?.([400, 200, 400]);
  };
  const stop = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };
  return { arm, start, stop };
}

export default function ContactPage() {
  const deviceId = useDeviceParam();
  const [snap, setSnap] = useState<KioskSnapshot | null>(null);
  const [armed, setArmed] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [dismissedAt, setDismissedAt] = useState(0);
  const [callError, setCallError] = useState<string | null>(null);
  const ringer = useRinger();
  const rtcRef = useRef<{ client: IAgoraRTCClient; mic: IMicrophoneAudioTrack } | null>(null);

  useEffect(() => {
    const tick = async () => {
      try {
        const res = await fetch(kioskUrl(deviceId), { cache: 'no-store' });
        if (!res.ok) return;
        setSnap(await res.json());
      } catch {}
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deviceId]);

  const alerting =
    !!snap &&
    (snap.level === 'EVACUATE' ||
      snap.hazard === 'fire' ||
      Date.now() - snap.callRequestedAt < 120_000) &&
    snap.updatedAt > dismissedAt;

  useEffect(() => {
    if (alerting && armed && !inCall) ringer.start();
    else ringer.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerting, armed, inCall]);

  const answer = async () => {
    ringer.stop();
    setCallError(null);
    if (!snap?.channel) {
      setCallError('The kiosk has no live call right now. Start the conversation on the kiosk first.');
      return;
    }
    try {
      const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
      const tokenRes = await fetch(`/api/generate-agora-token?channel=${encodeURIComponent(snap.channel)}`);
      const { token, uid } = await tokenRes.json();
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      client.on('user-published', async (user, mediaType) => {
        await client.subscribe(user, mediaType);
        if (mediaType === 'audio') user.audioTrack?.play();
      });
      await client.join(process.env.NEXT_PUBLIC_AGORA_APP_ID!, snap.channel, token, Number(uid));
      const mic = await AgoraRTC.createMicrophoneAudioTrack();
      await client.publish([mic]);
      rtcRef.current = { client, mic };
      setInCall(true);
    } catch (err) {
      setCallError(err instanceof Error ? err.message : 'Could not join the call');
    }
  };

  const hangUp = async () => {
    const rtc = rtcRef.current;
    rtcRef.current = null;
    if (rtc) {
      rtc.mic.close();
      await rtc.client.leave();
    }
    setInCall(false);
    setDismissedAt(Date.now());
  };

  const level = snap?.level ?? 'SAFE';
  const fire = snap?.hazard === 'fire';
  const urgent = snap?.notes.filter((n) => n.urgent) ?? [];
  const other = snap?.notes.filter((n) => !n.urgent) ?? [];

  return (
    <>
    <Header title="Contact phone" />
    <main className="min-h-dvh bg-neutral-950 px-4 py-5 text-white">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        <header>
          <div className="text-xs uppercase tracking-widest text-neutral-400">Village contact</div>
          <h1 className="text-xl font-semibold">{snap?.contact.name ?? 'Site contact'}</h1>
        </header>

        {!armed && (
          <button
            type="button"
            onClick={() => { ringer.arm(); setArmed(true); }}
            className="rounded-2xl bg-white px-4 py-4 text-lg font-semibold text-black"
          >
            Tap to turn on alerts
          </button>
        )}

        <section
          className={`rounded-2xl p-5 ${alerting && !inCall ? 'animate-pulse' : ''}`}
          style={{ background: fire ? '#c2410c' : COLORS[level] }}
        >
          <div className="text-xs uppercase tracking-widest opacity-90">{snap?.site.name ?? 'Kiosk'}</div>
          <div className="text-4xl font-bold">{fire ? 'FIRE' : level}</div>
          {!fire && snap?.waterCm !== null && snap?.waterCm !== undefined && (
            <div className="text-sm">Water {snap.waterCm} cm{snap.etaMin !== null ? ` · evacuate in ~${Math.max(1, Math.round(snap.etaMin))} min` : ''}</div>
          )}
          {snap?.centre && !fire && (
            <div className="mt-1 text-sm">Residents sent to: <b>{snap.centre.name}</b></div>
          )}
          {snap?.powerOut && <div className="mt-1 text-sm font-semibold">Power cut at the kiosk (on battery)</div>}
        </section>

        {alerting && !inCall && (
          <div className="flex gap-2">
            <button type="button" onClick={answer} className="flex-1 rounded-2xl bg-green-600 py-4 text-lg font-semibold">
              Answer kiosk call
            </button>
            <button type="button" onClick={() => setDismissedAt(Date.now())} className="rounded-2xl bg-neutral-800 px-4">
              Dismiss
            </button>
          </div>
        )}
        {inCall && (
          <button type="button" onClick={hangUp} className="rounded-2xl bg-red-600 py-4 text-lg font-semibold">
            Hang up (live with kiosk)
          </button>
        )}
        {!alerting && !inCall && (
          <button type="button" onClick={answer} className="rounded-2xl border border-neutral-700 py-3 text-sm">
            Call the kiosk now
          </button>
        )}
        {callError && <p className="text-sm text-red-400">{callError}</p>}

        <section className="rounded-2xl border border-neutral-800 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-neutral-400">
            Rescue list ({urgent.length} urgent)
          </h2>
          <ul className="mt-2 space-y-2">
            {urgent.map((n) => (
              <li key={n.t} className="rounded-lg bg-red-950 p-2 text-sm">
                <b className="text-red-300">URGENT</b> · {n.text}
                <div className="text-[11px] text-neutral-400">{new Date(n.t).toLocaleTimeString()}</div>
              </li>
            ))}
            {other.slice(0, 5).map((n) => (
              <li key={n.t} className="rounded-lg bg-neutral-900 p-2 text-sm text-neutral-300">
                {n.text}
                <div className="text-[11px] text-neutral-500">{new Date(n.t).toLocaleTimeString()}</div>
              </li>
            ))}
            {!snap?.notes.length && <li className="text-sm text-neutral-500">Nothing reported yet.</li>}
          </ul>
        </section>

        <section className="rounded-2xl border border-neutral-800 p-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-neutral-400">Areas</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {snap?.areas.map((a) => (
              <li key={a.id} className="flex justify-between">
                <span>{a.name}{a.home ? ' (kiosk)' : ''}</span>
                <b style={{ color: COLORS[a.level] }}>{a.level}</b>
              </li>
            ))}
          </ul>
        </section>
        <p className="text-center text-[11px] text-neutral-500">Sample data for the hackathon demo</p>
      </div>
    </main>
    </>
  );
}
