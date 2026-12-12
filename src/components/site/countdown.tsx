'use client';
import { useEffect, useState } from 'react';

export function Countdown({ target, label }: { target: string; label: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (now === null) return null;
  const diff = Math.max(0, +new Date(target) - now);
  const parts = [['Days', 86400000], ['Hours', 3600000], ['Minutes', 60000], ['Seconds', 1000]] as const;
  let rest = diff;
  const vals = parts.map(([k, ms]) => { const v = Math.floor(rest / ms); rest -= v * ms; return [k, v] as const; });
  return (
    <div aria-live="polite">
      <p className="mb-2 text-xs uppercase tracking-[0.2em] text-white/70">{label}</p>
      <div className="flex gap-3">
        {vals.map(([k, v]) => (
          <div key={k} className="min-w-[64px] rounded-md bg-white/10 px-3 py-2 text-center backdrop-blur">
            <div className="font-serif text-2xl font-bold tabular-nums text-white">{String(v).padStart(2, '0')}</div>
            <div className="text-[10px] uppercase tracking-wider text-white/70">{k}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
