'use client';
import { useState } from 'react';
import { FileUpload } from '@/components/file-upload';

export function ProofUploadField({ conferenceId, registrationId }: { conferenceId: string; registrationId: string }) {
  const [path, setPath] = useState('');
  return (
    <div><input type="hidden" name="proof_path" value={path} />
      <FileUpload bucket="payment-documents" pathPrefix={`${conferenceId}/${registrationId}`} accept="application/pdf,image/*" label={path ? 'Proof uploaded ✓ (replace)' : 'Upload payment proof (PDF or image)'} maxMb={5}
        onUploaded={async (f) => { setPath(`payment-documents:${f.path}`); }} /></div>
  );
}
