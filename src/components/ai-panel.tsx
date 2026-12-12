'use client';
import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

function Render({ value }: { value: unknown }) {
  if (value == null || value === '') return <span className="text-muted-foreground">—</span>;
  if (Array.isArray(value)) return value.length === 0 ? <span className="text-muted-foreground">None</span> : (
    <ul className="list-disc space-y-1 pl-5">{value.map((v, i) => <li key={i}><Render value={v} /></li>)}</ul>);
  if (typeof value === 'object') return (
    <dl className="space-y-1">{Object.entries(value as Record<string, unknown>).map(([k, v]) => (
      <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{k.replace(/_/g, ' ')}</dt><dd><Render value={v} /></dd></div>))}</dl>);
  return <span>{String(value)}</span>;
}

/** Calls an AI endpoint and renders its JSON. Always labelled as advisory AI output. */
export function AiPanel({ endpoint, body, title, description, button = 'Run AI analysis' }: { endpoint: string; body: Record<string, unknown>; title: string; description: string; button?: string }) {
  const [busy, setBusy] = useState(false); const [out, setOut] = useState<unknown>(null); const [err, setErr] = useState<string | null>(null);
  return (
    <Card className="border-violet-200 dark:border-violet-900">
      <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-violet-600" />{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <Button variant="outline" size="sm" disabled={busy} onClick={async () => {
          setBusy(true); setErr(null);
          try { const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            const j = await r.json(); if (!r.ok) setErr(j.error ?? 'AI request failed'); else setOut(j.result ?? j); }
          catch { setErr('Network error'); }
          setBusy(false);
        }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{button}</Button>
        {err && <p className="text-red-600">{err}</p>}
        {out != null && <div className="rounded-md bg-violet-50 p-3 dark:bg-violet-950/40"><p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-violet-700">AI-generated · advisory only · verify before use</p><Render value={out} /></div>}
      </CardContent>
    </Card>
  );
}
