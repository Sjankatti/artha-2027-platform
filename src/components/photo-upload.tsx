'use client';
import { useState } from 'react';
import { FileUpload } from '@/components/file-upload';

/** Uploads an image to a public bucket and writes its public URL into a hidden form input. */
export function PhotoUpload({ bucket, pathPrefix, name, initial, label = 'Upload photo' }: { bucket: string; pathPrefix: string; name: string; initial?: string | null; label?: string }) {
  const [url, setUrl] = useState(initial ?? '');
  return (
    <div className="flex items-center gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt="" className="h-16 w-16 rounded-full object-cover" />}
      <input type="hidden" name={name} value={url} />
      <div className="flex-1"><FileUpload bucket={bucket} pathPrefix={pathPrefix} accept="image/png,image/jpeg,image/webp" label={label} maxMb={3}
        onUploaded={async (f) => { setUrl(f.publicUrl ?? ''); }} /></div>
    </div>
  );
}
