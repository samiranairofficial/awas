'use client';

import { useEffect, useState } from 'react';

interface Meta {
  width: number; height: number; lineY: number | null; cm: number | null; threshold: number; t: number;
  config: { frameEmptyY: number; frameFullY: number; frameFullCm: number; frameThreshold: number; frameRotate: number };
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
            <img
              src={`/api/frame?t=${meta.t}`}
              alt="Latest camera frame"
              key={tick}
              className="absolute left-1/2 top-1/2 max-w-none"
              style={{
                // The stored JPEG is unrotated; show it the way the server analysed it.
                width: c?.frameRotate === 0 ? '100%' : `${(meta.height / meta.width) * 100}%`,
                transform: `translate(-50%, -50%) rotate(${c?.frameRotate === 90 ? -90 : c?.frameRotate === 270 ? 90 : 0}deg)`,
              }}
            />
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
        <p className="text-xs text-neutral-400">Three marks on the bottle: fill to each mark, then press its button.</p>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" className="rounded-xl bg-[#0e7a50] py-3 text-sm font-semibold" onClick={() => { if (meta?.lineY == null) { setMsg('No water line detected.'); return; } setConfig({ frameEmptyY: meta.lineY }); setMsg('Bottom mark saved (0 cm).'); }}>1. Bottom mark<br /><span className="font-normal opacity-80">SAFE, 0 cm</span></button>
          <button type="button" className="rounded-xl bg-[#d97706] py-3 text-sm font-semibold" onClick={() => { if (meta?.cm == null) { setMsg('Set the bottom and top marks first.'); return; } setConfig({ watchCm: Math.round(meta.cm * 10) / 10 }); setMsg(`WATCH line saved at ${meta.cm.toFixed(1)} cm.`); }}>2. Amber mark<br /><span className="font-normal opacity-80">WATCH</span></button>
          <button type="button" className="rounded-xl bg-[#b3221c] py-3 text-sm font-semibold" onClick={() => { if (meta?.lineY == null) { setMsg('No water line detected.'); return; } const full = c?.frameFullCm ?? 15; setConfig({ frameFullY: meta.lineY, evacuateCm: full }); setMsg(`Top mark saved (${full} cm) = EVACUATE.`); }}>3. Top mark<br /><span className="font-normal opacity-80">EVACUATE</span></button>
        </div>
        <p className="text-xs text-neutral-500">Order: bottom mark, then top mark, then fill to the middle mark and press 2.</p>
        <label className="flex items-center justify-between text-sm"><span>Full height (cm)</span>
          <input type="number" defaultValue={c?.frameFullCm ?? 15} onBlur={(e) => setConfig({ frameFullCm: Number(e.target.value) || 1 })} className="w-24 rounded-lg bg-neutral-800 p-2 text-right" /></label>
        <label className="flex flex-col gap-1 text-sm"><span className="flex justify-between"><span>Water threshold ({c && c.frameThreshold > 0 ? 'manual' : 'auto'})</span><b>{Math.round(meta?.threshold ?? 0)}</b></span>
          <input type="range" min={0} max={220} value={c?.frameThreshold ?? 0} onChange={(e) => setConfig({ frameThreshold: Number(e.target.value) })} /><span className="text-xs text-neutral-500">0 = automatic. Drag only if the yellow line is wrong.</span></label>
        <div className="flex items-center justify-between text-sm"><span>Camera mounting</span>
          <span className="flex gap-1">{[0, 90, 270].map((r) => (
            <button key={r} type="button" onClick={() => setConfig({ frameRotate: r })} className={`rounded-lg px-3 py-1 ${c?.frameRotate === r ? 'bg-white text-black' : 'bg-neutral-800'}`}>{r}°</button>
          ))}</span></div>
        <button type="button" className="text-xs text-neutral-500 underline" onClick={() => setConfig({ frameEmptyY: -1, frameFullY: -1 })}>Reset calibration</button>
      </div>
    </main>
  );
}
