'use client';
import { useState } from 'react';
import { FileUpload } from '@/components/file-upload';

export function TemplateBackground({ conferenceId, initial }: { conferenceId: string; initial?: string | null }) {
  const [v, setV] = useState(initial ?? '');
  return (
    <div className="space-y-1"><p className="text-sm font-medium">Background image (PNG/JPG, full page){v && <button type="button" className="ml-3 text-xs text-red-600" onClick={() => setV('')}>remove</button>}</p>
      <input type="hidden" name="background_path" value={v} />
      <FileUpload bucket="conference-assets" pathPrefix={`${conferenceId}/certificates`} accept="image/png,image/jpeg" maxMb={8} label={v ? 'Background set ✓ (replace)' : 'Upload background'} onUploaded={async (f) => { setV(f.publicUrl ?? ''); }} />
    </div>
  );
}
