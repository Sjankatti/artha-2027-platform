'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { safeFileName } from '@/lib/utils';

/**
 * Uploads directly from the browser to a Supabase Storage bucket (RLS storage policies enforce access),
 * then calls `onUploaded` (usually a server action) to record metadata.
 */
export function FileUpload({ bucket, pathPrefix, accept, label, maxMb = 20, onUploaded, upsert }: {
  bucket: string; pathPrefix: string; accept?: string; label: string; maxMb?: number; upsert?: boolean;
  onUploaded: (info: { bucket: string; path: string; name: string; mime: string; size: number; publicUrl?: string }) => Promise<{ error?: string } | void>;
}) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  async function handle(file: File) {
    if (file.size > maxMb * 1024 * 1024) { setMsg(`File exceeds ${maxMb} MB`); return; }
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const path = `${pathPrefix}/${Date.now()}-${safeFileName(file.name)}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: !!upsert });
    if (error) { setMsg(error.message); setBusy(false); return; }
    const publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
    const r = await onUploaded({ bucket, path, name: file.name, mime: file.type, size: file.size, publicUrl });
    setBusy(false);
    if (r && r.error) { setMsg(r.error); await supabase.storage.from(bucket).remove([path]); return; }
    setMsg(`Uploaded ${file.name}`); router.refresh();
  }
  return (
    <div>
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-border p-4 text-sm hover:border-[var(--brand)]">
        {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5 text-brand" />}
        <span>{label} <span className="text-muted-foreground">(max {maxMb} MB)</span></span>
        <input type="file" className="sr-only" accept={accept} disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); e.target.value = ''; }} />
      </label>
      {msg && <p className="mt-2 text-xs text-muted-foreground" role="status">{msg}</p>}
    </div>
  );
}
