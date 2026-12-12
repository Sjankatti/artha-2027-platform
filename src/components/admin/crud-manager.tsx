'use client';
import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus, Trash2, Sparkles, Loader2, X } from 'lucide-react';
import { ENTITIES, type FieldDef } from '@/lib/crud-config';
import { saveEntity, deleteEntity } from '@/app/admin/actions';
import { Button } from '@/components/ui/button';
import { Input, Textarea, Select, Field } from '@/components/ui/input';
import { Table, THead, TBody, TR, TH, TD, Empty } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { FormMessage } from '@/components/form-message';
import { SubmitButton } from '@/components/submit-button';
import { FileUpload } from '@/components/file-upload';

type Row = Record<string, unknown> & { id: string };
type Opt = { value: string; label: string };

const toIstInput = (iso: unknown) => {
  if (!iso) return '';
  const d = new Date(String(iso)); const ist = new Date(d.getTime() + 5.5 * 3600_000);
  return ist.toISOString().slice(0, 16);
};
const display = (v: unknown) => {
  if (v === true) return <Badge tone="green">Yes</Badge>;
  if (v === false) return <Badge>No</Badge>;
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  return v == null ? '' : String(v);
};

export function CrudManager({ entity, conferenceId, rows, options = {}, defaults = {} }: {
  entity: string; conferenceId: string; rows: Row[]; options?: Record<string, Opt[]>; defaults?: Record<string, unknown>;
}) {
  const def = ENTITIES[entity];
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const action = useMemo(() => saveEntity.bind(null, entity, conferenceId), [entity, conferenceId]);
  const [state, formAction] = useActionState(action, null);
  const router = useRouter();
  useEffect(() => { if (state?.ok) { setEditing(null); router.refresh(); } }, [state, router]);

  return (
    <div className="space-y-4">
      <div className="flex justify-between"><p className="text-sm text-muted-foreground">{rows.length} {def.title.toLowerCase()}</p>
        <Button size="sm" onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add {def.singular}</Button></div>
      {editing && (
        <div className="rounded-lg border-2 border-[var(--brand)] p-5">
          <div className="mb-4 flex justify-between"><h3 className="font-semibold">{editing === 'new' ? `New ${def.singular}` : `Edit ${def.singular}`}</h3>
            <button onClick={() => setEditing(null)} aria-label="Close"><X className="h-4 w-4" /></button></div>
          <EntityForm key={editing === 'new' ? 'new' : editing.id} entity={entity} fields={def.fields} row={editing === 'new' ? defaults : editing}
            options={options} conferenceId={conferenceId} formAction={formAction} />
          <div className="mt-3"><FormMessage state={state} /></div>
        </div>
      )}
      {rows.length === 0 ? <Empty title={`No ${def.title.toLowerCase()} yet`} /> : (
        <Table><THead><tr>{def.columns.map((c) => <TH key={c}>{def.fields.find((f) => f.name === c)?.label ?? c}</TH>)}<TH className="w-24" /></tr></THead>
          <TBody>{rows.map((r) => (
            <TR key={r.id}>{def.columns.map((c) => {
              const opt = options[c]?.find((o) => o.value === r[c]);
              return <TD key={c}>{opt ? opt.label : display(r[c])}</TD>;
            })}
              <TD className="whitespace-nowrap text-right">
                <Button variant="ghost" size="icon" onClick={() => setEditing(r)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="icon" aria-label="Delete" onClick={async () => {
                  if (!window.confirm(`Delete this ${def.singular}? This cannot be undone.`)) return;
                  const res = await deleteEntity(entity, conferenceId, r.id); if (res?.error) window.alert(res.error); router.refresh();
                }}><Trash2 className="h-4 w-4 text-red-600" /></Button></TD></TR>))}
          </TBody></Table>
      )}
    </div>
  );
}

function EntityForm({ entity, fields, row, options, conferenceId, formAction }: { entity: string; fields: FieldDef[]; row: Record<string, unknown>; options: Record<string, Opt[]>; conferenceId: string; formAction: (fd: FormData) => void }) {
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [aiBusy, setAiBusy] = useState(false); const [aiFlag, setAiFlag] = useState(Boolean(row.ai_generated)); const [aiErr, setAiErr] = useState('');
  const [prompt, setPrompt] = useState('');
  return (
    <form action={formAction} className="space-y-4">
      {typeof row.id === 'string' && <input type="hidden" name="id" value={row.id} />}
      {entity === 'pages' && (
        <div className="rounded-md bg-violet-50 p-3 dark:bg-violet-950/40">
          <p className="mb-2 flex items-center gap-2 text-sm font-medium"><Sparkles className="h-4 w-4 text-violet-600" />AI content assistant</p>
          <div className="flex gap-2"><Input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="e.g. Write a professional call for papers for an international conference on AI, economics and sustainability" />
            <Button type="button" variant="outline" disabled={aiBusy || !prompt} onClick={async () => {
              setAiBusy(true); setAiErr('');
              const r = await fetch('/api/ai/content', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ conferenceId, instruction: prompt, pageKey: (document.querySelector('[name=page_key]') as HTMLSelectElement)?.value }) });
              const j = await r.json(); setAiBusy(false);
              if (!r.ok) { setAiErr(j.error ?? 'AI error'); return; }
              if (bodyRef.current) bodyRef.current.value = j.text; setAiFlag(true);
              const st = document.querySelector('[name=status]') as HTMLSelectElement | null; if (st) st.value = 'pending_approval';
            }}>{aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Generate'}</Button></div>
          {aiErr && <p className="mt-1 text-xs text-red-600">{aiErr}</p>}
          <p className="mt-1 text-xs text-muted-foreground">Generated text is a draft. Review every fact, then set status to Published to approve.</p>
          <input type="hidden" name="ai_generated" value={String(aiFlag)} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f) => <FieldInput key={f.name} f={f} value={row[f.name]} options={options[f.name]} conferenceId={conferenceId} bodyRef={f.name === 'body_md' ? bodyRef : undefined} />)}
      </div>
      <SubmitButton>Save</SubmitButton>
    </form>
  );
}

function FieldInput({ f, value, options, conferenceId, bodyRef }: { f: FieldDef; value: unknown; options?: Opt[]; conferenceId: string; bodyRef?: React.RefObject<HTMLTextAreaElement | null> }) {
  const wide = f.type === 'textarea' || f.type === 'image';
  const [img, setImg] = useState(String(value ?? ''));
  let input: React.ReactNode;
  switch (f.type) {
    case 'textarea': input = <Textarea ref={bodyRef} name={f.name} defaultValue={String(value ?? '')} rows={f.name === 'body_md' || f.name === 'body_html' || f.name === 'content' ? 14 : 4} required={f.required} />; break;
    case 'boolean': input = <input type="checkbox" name={f.name} defaultChecked={value === undefined ? true : Boolean(value)} className="h-5 w-5" />; break;
    case 'number': input = <Input type="number" step="any" name={f.name} defaultValue={value == null ? '' : String(value)} required={f.required} />; break;
    case 'datetime': input = <Input type="datetime-local" name={f.name} defaultValue={toIstInput(value)} required={f.required} />; break;
    case 'date': input = <Input type="date" name={f.name} defaultValue={String(value ?? '')} required={f.required} />; break;
    case 'tags': input = <Input name={f.name} defaultValue={Array.isArray(value) ? value.join(', ') : ''} placeholder="comma, separated" />; break;
    case 'select': {
      const opts: Opt[] = options ?? (f.options ?? []).map((o) => (typeof o === 'string' ? { value: o, label: o.replace(/_/g, ' ') } : o));
      input = <Select name={f.name} defaultValue={String(value ?? '')} required={f.required}>{!f.required && <option value="">—</option>}{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>; break;
    }
    case 'image': input = (
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img && <img src={img} alt="" className="h-16 w-16 rounded object-cover" />}
        <input type="hidden" name={f.name} value={img} />
        <div className="flex-1"><FileUpload bucket={f.bucket ?? 'conference-assets'} pathPrefix={conferenceId} accept="image/png,image/jpeg,image/webp" label="Upload image" maxMb={5}
          onUploaded={async (u) => { setImg(u.publicUrl ?? ''); }} /></div>
        {img && <Button type="button" variant="ghost" size="sm" onClick={() => setImg('')}>Remove</Button>}
      </div>); break;
    default: input = <Input type={f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : f.type === 'color' ? 'color' : 'text'} name={f.name} defaultValue={String(value ?? '')} required={f.required} />;
  }
  return <Field label={f.label} hint={f.hint} className={wide ? 'sm:col-span-2' : ''}>{input}</Field>;
}
