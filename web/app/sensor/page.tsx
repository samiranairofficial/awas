'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDeviceParam } from '@/components/DeviceContext';
import { Header } from '@/components/awas/Shell';

/**
 * Camera water-level sensor.
 *
 * Points a phone or laptop camera at the clear bottle with its paper gauge.
 * Classic vision, no AI model: in a vertical strip in the middle of the frame,
 * each row is scored by how dark/colourful it is (tinted water vs. white paper).
 * The water line is the first row of a long run of "water" rows. Two taps
 * calibrate it: EMPTY (0 cm) and FULL (a known height). Readings go to
 * POST /api/level as water_cm every 2 s, same as the Mosaico's ToF path.
 */

const STORE = 'awas-sensor-cal';
const STRIP = { x0: 0.42, x1: 0.58 }; // fraction of frame width
const RUN = 10; // rows in a row that must look like water
const POST_MS = 2000;

interface Cal {
  emptyY: number | null; // row of the water line when empty (bottom)
  fullY: number | null; // row of the water line at fullCm
  fullCm: number;
  threshold: number; // 0-255 darkness score
}

const DEFAULT_CAL: Cal = { emptyY: null, fullY: null, fullCm: 15, threshold: 70 };

export default function SensorPage() {
  const deviceId = useDeviceParam();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [cal, setCal] = useState<Cal>(DEFAULT_CAL);
  const [lineY, setLineY] = useState<number | null>(null);
  const [cm, setCm] = useState<number | null>(null);
  const [level, setLevel] = useState<string>('–');
  const [status, setStatus] = useState('Starting camera…');
  const [sending, setSending] = useState(true);
  const history = useRef<number[]>([]);
  const lastPost = useRef(0);
  const calRef = useRef(cal);
  useEffect(() => { calRef.current = cal; }, [cal]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) setCal({ ...DEFAULT_CAL, ...JSON.parse(raw) });
    } catch {}
  }, []);

  const saveCal = (next: Cal) => {
    setCal(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {}
  };

  // Start the camera (rear camera on phones).
  useEffect(() => {
    let stream: MediaStream | null = null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setStatus('Camera on. Point at the bottle, then calibrate.');
        }
      } catch (e) {
        setStatus(`Camera blocked: ${e instanceof Error ? e.message : 'unknown'}. Needs HTTPS or localhost.`);
      }
    })();
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  const analyse = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;
    const w = (canvas.width = video.videoWidth || 640);
    const h = (canvas.height = video.videoHeight || 480);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);

    const x0 = Math.floor(w * STRIP.x0);
    const x1 = Math.floor(w * STRIP.x1);
    const { data } = ctx.getImageData(x0, 0, x1 - x0, h);
    const stripW = x1 - x0;
    const c = calRef.current;

    // Row score: darkness plus colour saturation, so tinted water beats white paper.
    const scores = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = 0; x < stripW; x++) {
        const i = (y * stripW + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        sum += 255 - lum + sat * 0.5;
      }
      scores[y] = sum / stripW;
    }

    // Water line: first row from the top where RUN consecutive rows score above the threshold.
    let found: number | null = null;
    let run = 0;
    for (let y = 0; y < h; y++) {
      if (scores[y] > c.threshold) {
        run++;
        if (run >= RUN) { found = y - RUN + 1; break; }
      } else {
        run = 0;
      }
    }
    setLineY(found);

    // Overlay
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, 0, stripW, h);
    if (c.emptyY !== null) { ctx.strokeStyle = '#0e7a50'; ctx.beginPath(); ctx.moveTo(0, c.emptyY); ctx.lineTo(w, c.emptyY); ctx.stroke(); }
    if (c.fullY !== null) { ctx.strokeStyle = '#b3221c'; ctx.beginPath(); ctx.moveTo(0, c.fullY); ctx.lineTo(w, c.fullY); ctx.stroke(); }
    if (found !== null) { ctx.strokeStyle = '#f2b01e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x0 - 20, found); ctx.lineTo(x1 + 20, found); ctx.stroke(); }

    // Convert to cm when calibrated.
    if (found !== null && c.emptyY !== null && c.fullY !== null && c.emptyY !== c.fullY) {
      const raw = ((c.emptyY - found) / (c.emptyY - c.fullY)) * c.fullCm;
      const clamped = Math.max(0, Math.min(c.fullCm * 1.5, raw));
      history.current = [...history.current, clamped].slice(-5);
      const sorted = [...history.current].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      setCm(Math.round(median * 10) / 10);
    } else {
      setCm(null);
    }
  }, []);

  // Analyse 4x per second; send every 2 s.
  useEffect(() => {
    const id = setInterval(analyse, 250);
    return () => clearInterval(id);
  }, [analyse]);

  useEffect(() => {
    if (!sending || cm === null) return;
    const now = Date.now();
    if (now - lastPost.current < POST_MS) return;
    lastPost.current = now;
    fetch(`/api/level?device=${encodeURIComponent(deviceId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ water_cm: cm }),
    })
      .then((r) => r.json())
      .then((r) => setLevel(r.level ?? '–'))
      .catch(() => setLevel('offline'));
  }, [cm, sending, deviceId]);

  const calibrate = (which: 'emptyY' | 'fullY') => {
    if (lineY === null) { setStatus('No water line detected yet. Adjust the threshold or lighting.'); return; }
    saveCal({ ...cal, [which]: lineY });
    setStatus(which === 'emptyY' ? 'EMPTY line saved (0 cm).' : `FULL line saved (${cal.fullCm} cm).`);
  };

  const calibrated = cal.emptyY !== null && cal.fullY !== null;

  return (
    <>
    <Header title="Camera sensor" />
    <main className="min-h-dvh bg-neutral-950 p-4 text-white">
      <div className="mx-auto flex max-w-md flex-col gap-3">
        <header className="flex items-baseline justify-between">
          <h1 className="text-xl font-semibold">AWAS camera sensor</h1>
          <span className="text-xs text-neutral-400">classic vision · no AI model</span>
        </header>

        <div className="relative overflow-hidden rounded-2xl bg-black">
          <video ref={videoRef} playsInline muted className="hidden" />
          <canvas ref={canvasRef} className="w-full" />
          <div className="absolute left-3 top-3 rounded-lg bg-black/60 px-3 py-1 text-sm">
            {cm !== null ? <b>{cm} cm</b> : 'not calibrated'} · level <b>{level}</b>
          </div>
        </div>

        <p className="text-sm text-neutral-300">{status}</p>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => calibrate('emptyY')} className="rounded-xl bg-[#0e7a50] py-3 font-semibold">
            Set EMPTY (0 cm)
          </button>
          <button type="button" onClick={() => calibrate('fullY')} className="rounded-xl bg-[#b3221c] py-3 font-semibold">
            Set FULL ({cal.fullCm} cm)
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 text-sm">
          <span>Full height (cm)</span>
          <input
            type="number"
            value={cal.fullCm}
            onChange={(e) => saveCal({ ...cal, fullCm: Number(e.target.value) || 1 })}
            className="w-24 rounded-lg bg-neutral-800 p-2 text-right"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="flex justify-between"><span>Water threshold (raise if paper counts as water)</span><b>{cal.threshold}</b></span>
          <input type="range" min={20} max={200} value={cal.threshold} onChange={(e) => saveCal({ ...cal, threshold: Number(e.target.value) })} />
        </label>

        <div className="flex items-center justify-between rounded-xl bg-neutral-900 p-3 text-sm">
          <span>{calibrated ? 'Sending readings to the kiosk' : 'Calibrate both lines to start sending'}</span>
          <button type="button" onClick={() => setSending((s) => !s)} className={`rounded-lg px-3 py-1 font-semibold ${sending ? 'bg-[#0e7a50]' : 'bg-neutral-700'}`}>
            {sending ? 'ON' : 'OFF'}
          </button>
        </div>

        <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-400">
          <li>Prop the phone so the bottle fills the white strip, gauge behind it, tinted water inside.</li>
          <li>With the bottle at its lowest level, tap <b>Set EMPTY</b>. The yellow line should sit on the water surface.</li>
          <li>Fill to the EVACUATE mark, tap <b>Set FULL</b>. Pour it back out.</li>
          <li>Readings now drive the kiosk, the device screen and the agent, exactly like the ToF module would.</li>
        </ol>
        <button type="button" onClick={() => saveCal(DEFAULT_CAL)} className="text-xs text-neutral-500 underline">Reset calibration</button>
      </div>
    </main>
    </>
  );
}
