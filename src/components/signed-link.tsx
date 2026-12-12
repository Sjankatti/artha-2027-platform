'use client';
import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

/** Generates a short-lived signed URL with the user's own session (storage RLS decides access). */
export function SignedLink({ bucket, path, children }: { bucket: string; path: string; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="inline-flex items-center gap-1 text-brand underline-offset-4 hover:underline" disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { data, error } = await createClient().storage.from(bucket).createSignedUrl(path, 120);
        setBusy(false);
        if (error || !data) { alert(error?.message ?? 'Unable to create download link'); return; }
        window.open(data.signedUrl, '_blank', 'noopener');
      }}>
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}{children}
    </button>
  );
}
