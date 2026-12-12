'use client';
import { FileUpload } from '@/components/file-upload';
import { registerPaperFile } from '@/app/dashboard/actions';

export function PaperFileUpload({ paperId, conferenceId, version, bucket, role, label, accept, maxMb }: {
  paperId: string; conferenceId: string; version: number; bucket: string; role: string; label: string; accept?: string; maxMb?: number;
}) {
  return <FileUpload bucket={bucket} pathPrefix={`${conferenceId}/${paperId}/v${version}`} accept={accept} label={label} maxMb={maxMb}
    onUploaded={(f) => registerPaperFile({ paperId, bucket: f.bucket, path: f.path, role, name: f.name, mime: f.mime, size: f.size })} />;
}
