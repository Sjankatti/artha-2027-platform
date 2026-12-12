'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Award } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, Field } from '@/components/ui/input';

export function GeneratePanel({ conferenceId, templates }: { conferenceId: string; templates: { id: string; name: string; cert_type: string }[] }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null); const router = useRouter();
  const [tpl, setTpl] = useState(templates[0]?.id ?? ''); const [email, setEmail] = useState(true);
  return (
    <Card className="border-[var(--accent)]"><CardHeader><CardTitle className="flex items-center gap-2"><Award className="h-5 w-5" />Bulk generation</CardTitle>
      <CardDescription>Generates certificates for every eligible recipient of the template’s type who doesn’t already have one, then optionally emails them.</CardDescription></CardHeader>
      <CardContent className="flex flex-wrap items-end gap-4">
        <Field label="Template"><Select value={tpl} onChange={(e) => setTpl(e.target.value)}>{templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.cert_type.replace(/_/g, ' ')})</option>)}</Select></Field>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} />Email recipients</label>
        <Button disabled={busy || !tpl} onClick={async () => {
          setBusy(true); setMsg(null);
          const r = await fetch('/api/certificates/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conferenceId, templateId: tpl, email }) });
          const j = await r.json(); setBusy(false);
          setMsg(r.ok ? `Generated ${j.generated}, skipped ${j.skipped} (already issued), ineligible ${j.ineligible}.${j.errors?.length ? ` Errors: ${j.errors.slice(0, 3).join('; ')}` : ''}` : j.error); router.refresh();
        }}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Generate</Button>
        <a className="pb-2 text-sm text-brand underline" href={`/api/certificates/zip?conference=${conferenceId}`}>Download all as ZIP</a>
        {msg && <p className="w-full text-sm" role="status">{msg}</p>}
      </CardContent></Card>
  );
}
