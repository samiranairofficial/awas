'use client';

import { useEffect, useState } from 'react';

interface Meta {
  width: number; height: number; lineY: number | null; cm: number | null; t: number;
  config: { frameEmptyY: number; frameFullY: number; frameFullCm: number; frameThreshold: number };
}

/** Calibration view for the Mosaico camera: shows the latest frame and the detected water line. */
export default function FramePage() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch('/api/frame?meta=1', { cache: 'no-store' });
        setMeta(await r.json());
        setTick((n) => n + 1);
      } catch {}
    }, 1500);
    return () => clearInterval(id);
  }, []);

  const setConfig = async (config: Record<string, number>) => {
    await fetch('/api/kiosk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'config', config }) });
  };
  const c = meta?.config;
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); }, [tick]);
  const fresh = !!meta && now - meta.t < 10_000;
  const pct = (y: number | null | undefined) => (meta && y != null && y >= 0 ? `${(y / meta.height) * 100}%` : null);

  return (
    <main className="min-h-dvh bg-neutral-950 p-4 text-white">
      <div className="mx-auto flex max-w-md flex-col gap-3">
        <header className="flex items-baseline justify-between">
          <h1 className="text-xl font-semibold">AWAS device camera</h1>
          <span className={`text-xs ${fresh ? 'text-green-400' : 'text-neutral-500'}`}>{fresh ? 'live from Mosaico' : 'no recent frame'}</span>
        </header>
        <div className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: meta && meta.width ? `${meta.width}/${meta.height}` : '4/3' }}>
          {meta && meta.t > 0 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/frame?t=${meta.t}`} alt="Latest camera frame" className="h-full w-full object-cover" key={tick} />
          )}
          <div className="absolute inset-y-0 left-[42%] w-[16%] border-x border-white/70" />
          {pct(c?.frameEmptyY) && <div className="absolute inset-x-0 h-0.5 bg-[#0e7a50]" style={{ top: pct(c?.frameEmptyY)! }} />}
          {pct(c?.frameFullY) && <div className="absolute inset-x-0 h-0.5 bg-[#b3221c]" style={{ top: pct(c?.frameFullY)! }} />}
          {pct(meta?.lineY) && <div className="absolute inset-x-0 h-1 bg-[#f2b01e]" style={{ top: pct(meta?.lineY)! }} />}
          <div className="absolute left-3 top-3 rounded-lg bg-black/60 px-3 py-1 text-sm">
            {meta?.cm != null ? <b>{meta.cm.toFixed(1)} cm</b> : 'not calibrated'}{meta?.lineY == null ? ' · no water line' : ''}
          </div>
        </div>
        <p className="text-sm text-neutral-300">{msg || 'Yellow = detected water line. Green = EMPTY mark. Red = FULL mark.'}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="rounded-xl bg-[#0e7a50] py-3 font-semibold" onClick={() => { if (meta?.lineY == null) { setMsg('No water line detected.'); return; } setConfig({ frameEmptyY: meta.lineY }); setMsg('EMPTY saved.'); }}>Set EMPTY (0 cm)</button>
          <button type="button" className="rounded-xl bg-[#b3221c] py-3 font-semibold" onClick={() => { if (meta?.lineY == null) { setMsg('No water line detected.'); return; } setConfig({ frameFullY: meta.lineY }); setMsg('FULL saved.'); }}>Set FULL ({c?.frameFullCm ?? 15} cm)</button>
        </div>
        <label className="flex items-center justify-between text-sm"><span>Full height (cm)</span>
          <input type="number" defaultValue={c?.frameFullCm ?? 15} onBlur={(e) => setConfig({ frameFullCm: Number(e.target.value) || 1 })} className="w-24 rounded-lg bg-neutral-800 p-2 text-right" /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="flex justify-between"><span>Water threshold</span><b>{c?.frameThreshold ?? 70}</b></span>
          <input type="range" min={20} max={200} value={c?.frameThreshold ?? 70} onChange={(e) => setConfig({ frameThreshold: Number(e.target.value) })} /></label>
        <button type="button" className="text-xs text-neutral-500 underline" onClick={() => setConfig({ frameEmptyY: -1, frameFullY: -1 })}>Reset calibration</button>
      </div>
    </main>
  );
}
