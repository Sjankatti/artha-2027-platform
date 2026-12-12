'use client';
import { useState } from 'react';
import { FileUpload } from '@/components/file-upload';

export function FileUploadToField({ conferenceId, name, initial, label }: { conferenceId: string; name: string; initial?: string | null; label: string }) {
  const [v, setV] = useState(initial ?? '');
  return <div><input type="hidden" name={name} value={v} /><FileUpload bucket="proceedings" pathPrefix={conferenceId} accept="application/pdf" maxMb={500} label={v ? `${label} ✓ uploaded (replace)` : label} onUploaded={async (f) => { setV(`proceedings:${f.path}`); }} /></div>;
}
