'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export type Author = { full_name: string; email: string; orcid?: string; country?: string; institution?: string; department?: string; is_corresponding?: boolean; is_presenting?: boolean };

export function AuthorsEditor({ initial, name = 'authors', disabled }: { initial: Author[]; name?: string; disabled?: boolean }) {
  const [authors, setAuthors] = useState<Author[]>(initial.length ? initial : [{ full_name: '', email: '', is_corresponding: true }]);
  const set = (i: number, patch: Partial<Author>) => setAuthors((a) => a.map((x, j) => (j === i ? { ...x, ...patch } : patch.is_corresponding ? { ...x, is_corresponding: false } : x)));
  const move = (i: number, d: number) => setAuthors((a) => { const b = [...a]; const [x] = b.splice(i, 1); b.splice(i + d, 0, x); return b; });
  return (
    <div className="space-y-3">
      <input type="hidden" name={name} value={JSON.stringify(authors)} />
      {authors.map((a, i) => (
        <fieldset key={i} disabled={disabled} className="rounded-lg border border-border p-4">
          <div className="mb-3 flex items-center justify-between">
            <legend className="text-sm font-semibold">Author {i + 1}{i === 0 ? ' (first author)' : ''}</legend>
            <div className="flex gap-1">
              <Button type="button" variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon" disabled={i === authors.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon" disabled={authors.length === 1} onClick={() => setAuthors((x) => x.filter((_, j) => j !== i))} aria-label="Remove author"><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input placeholder="Full name *" value={a.full_name} onChange={(e) => set(i, { full_name: e.target.value })} required />
            <Input placeholder="Email *" type="email" value={a.email} onChange={(e) => set(i, { email: e.target.value })} required />
            <Input placeholder="Institution(s) * — separate multiple with |" value={a.institution ?? ''} onChange={(e) => set(i, { institution: e.target.value })} required className="sm:col-span-2" />
            <Input placeholder="Department" value={a.department ?? ''} onChange={(e) => set(i, { department: e.target.value })} />
            <Input placeholder="Country" value={a.country ?? ''} onChange={(e) => set(i, { country: e.target.value })} />
            <Input placeholder="ORCID (0000-0000-0000-0000)" value={a.orcid ?? ''} onChange={(e) => set(i, { orcid: e.target.value })} />
            <div className="flex items-center gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" name={`${name}-corr`} checked={!!a.is_corresponding} onChange={() => set(i, { is_corresponding: true })} />Corresponding</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={!!a.is_presenting} onChange={(e) => setAuthors((x) => x.map((y, j) => (j === i ? { ...y, is_presenting: e.target.checked } : y)))} />Presenting</label>
            </div>
          </div>
        </fieldset>
      ))}
      {!disabled && <Button type="button" variant="outline" size="sm" onClick={() => setAuthors((a) => [...a, { full_name: '', email: '' }])}><Plus className="h-4 w-4" />Add co-author</Button>}
    </div>
  );
}
