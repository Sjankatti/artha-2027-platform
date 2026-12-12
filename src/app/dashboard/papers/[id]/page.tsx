import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { ActionForm } from '@/components/action-form';
import { AuthorsEditor, type Author } from '@/components/authors-editor';
import { PaperFileUpload } from '@/components/paper-file-upload';
import { SignedLink } from '@/components/signed-link';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatDateTime, humanize } from '@/lib/utils';
import { updatePaper, submitPaper, startRevision, withdrawPaper, submitCameraReady } from '../../actions';

const ACCEPTED = ['accepted', 'conditionally_accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready', 'published'];

export default async function PaperDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const { id } = await params; const { created } = await searchParams;
  const { supabase, user } = await requireUser();
  const { data: paper } = await supabase.from('papers').select('*, conferences(slug, acronym), conference_tracks(title)').eq('id', id).maybeSingle();
  if (!paper) notFound();
  const owner = paper.submitter_id === user.id;
  const [{ data: authors }, { data: files }, { data: history }, { data: tracks }, { data: versions }, { data: cr }, { data: reviews }, { data: pub }] = await Promise.all([
    supabase.from('paper_authors').select('*, paper_affiliations(institution, department)').eq('paper_id', id).order('author_order'),
    supabase.from('paper_files').select('*, paper_versions(version_number)').eq('paper_id', id).order('created_at'),
    supabase.from('paper_status_history').select('*').eq('paper_id', id).order('created_at'),
    supabase.from('conference_tracks').select('id, title').eq('conference_id', paper.conference_id).order('display_order'),
    supabase.from('paper_versions').select('*').eq('paper_id', id).order('version_number'),
    supabase.from('camera_ready_submissions').select('*').eq('paper_id', id).maybeSingle(),
    paper.reviews_released ? supabase.rpc('get_author_reviews', { p_paper: id }) : Promise.resolve({ data: [] }),
    supabase.from('published_papers').select('*').eq('paper_id', id).maybeSingle(),
  ]);
  const editable = owner && ['draft', 'submitted', 'revision_required'].includes(paper.status);
  const initialAuthors: Author[] = (authors ?? []).map((a) => ({ full_name: a.full_name, email: a.email, orcid: a.orcid ?? '', country: a.country ?? '',
    institution: (a.paper_affiliations ?? []).map((x: { institution: string }) => x.institution).join(' | '), department: a.paper_affiliations?.[0]?.department ?? '',
    is_corresponding: a.is_corresponding, is_presenting: a.is_presenting }));
  const currentFiles = (files ?? []).filter((f) => f.version_id && f.paper_versions?.version_number === paper.current_version);
  const hasManuscript = currentFiles.some((f) => f.file_role === 'manuscript');
  const bucket = paper.status === 'revision_required' ? 'revised-manuscripts' : 'manuscript-submissions';
  const latestVersion = versions?.[versions.length - 1];
  const revisionAskedAt = [...(history ?? [])].reverse().find((h) => h.to_status === 'revision_required')?.created_at;
  const revisionStarted = paper.status === 'revision_required' && latestVersion?.kind === 'revision' && !!revisionAskedAt && +new Date(latestVersion.created_at) > +new Date(revisionAskedAt);

  return (
    <>
      <PageTitle title={paper.title} description={`${paper.conferences?.acronym} · ${paper.paper_code ?? 'Draft (Paper ID assigned on submission)'} · ${paper.conference_tracks?.title ?? ''}`}
        actions={<StatusBadge status={paper.status} />} />
      {created && <p className="mb-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">Draft saved. Upload your manuscript PDF below, then click <b>Submit paper</b>.</p>}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {owner && ['draft', 'submitted', 'revision_required'].includes(paper.status) && (
            <Card><CardHeader><CardTitle>Manuscript files</CardTitle><CardDescription>Version {paper.current_version}. The review copy must be an anonymised PDF.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {paper.status === 'revision_required' && !revisionStarted ? (
                  <ActionForm action={startRevision} submit="Start revision">
                    <input type="hidden" name="paper_id" value={id} />
                    <Field label="Response to reviewers" hint="Explain how each comment was addressed."><Textarea name="response" rows={6} required /></Field>
                  </ActionForm>
                ) : (
                  <>
                    <PaperFileUpload paperId={id} conferenceId={paper.conference_id} version={paper.current_version} bucket={bucket} role="manuscript" label="Upload manuscript PDF" accept="application/pdf" />
                    <PaperFileUpload paperId={id} conferenceId={paper.conference_id} version={paper.current_version} bucket={bucket} role="source_docx" label="Upload source (DOCX / LaTeX ZIP, optional)" accept=".docx,.zip" />
                    <PaperFileUpload paperId={id} conferenceId={paper.conference_id} version={paper.current_version} bucket={bucket} role="supplementary" label="Supplementary material (optional)" maxMb={50} />
                  </>
                )}
                {['draft', 'revision_required'].includes(paper.status) && (revisionStarted || paper.status === 'draft') && (
                  <ActionForm action={submitPaper} submit={paper.status === 'draft' ? 'Submit paper' : 'Submit revised paper'} variant="accent">
                    <input type="hidden" name="paper_id" value={id} />
                    {!hasManuscript && <p className="text-sm text-amber-700">Upload the manuscript PDF for this version before submitting.</p>}
                  </ActionForm>
                )}
              </CardContent></Card>
          )}

          {(files ?? []).length > 0 && (
            <Card><CardHeader><CardTitle>All files</CardTitle></CardHeader><CardContent>
              <Table><THead><tr><TH>File</TH><TH>Role</TH><TH>Version</TH><TH>Uploaded</TH></tr></THead>
                <TBody>{files!.map((f) => <TR key={f.id}><TD><SignedLink bucket={f.bucket} path={f.storage_path}>{f.original_name}</SignedLink></TD><TD>{humanize(f.file_role)}</TD><TD>v{f.paper_versions?.version_number ?? '—'}</TD><TD>{formatDateTime(f.created_at)}</TD></TR>)}</TBody></Table>
            </CardContent></Card>
          )}

          {(reviews ?? []).length > 0 && (
            <Card><CardHeader><CardTitle>Reviewer comments</CardTitle></CardHeader><CardContent className="space-y-4">
              {(reviews as { reviewer_label: string; recommendation: string; overall_score: number; comments_to_author: string }[]).map((r) => (
                <div key={r.reviewer_label} className="rounded-lg border border-border p-4"><p className="font-semibold">{r.reviewer_label} · <StatusBadge status={r.recommendation} /> {r.overall_score != null && <span className="text-sm text-muted-foreground">Score {r.overall_score}</span>}</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{r.comments_to_author}</p></div>))}
            </CardContent></Card>
          )}

          {ACCEPTED.includes(paper.status) && owner && (
            <Card><CardHeader><CardTitle>Camera-ready & copyright</CardTitle><CardDescription>Status: {humanize(cr?.status ?? 'camera_ready_pending')}</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={`/api/papers/${id}/acceptance-letter`}>Download acceptance letter</a>
                {['camera_ready_pending', 'conditionally_accepted'].includes(paper.status) && (<>
                  <PaperFileUpload paperId={id} conferenceId={paper.conference_id} version={paper.current_version} bucket="camera-ready-files" role="camera_ready_pdf" label="Final camera-ready PDF" accept="application/pdf" />
                  <PaperFileUpload paperId={id} conferenceId={paper.conference_id} version={paper.current_version} bucket="camera-ready-files" role="camera_ready_source" label="Final source (DOCX / LaTeX ZIP)" accept=".docx,.zip" maxMb={50} />
                  <PaperFileUpload paperId={id} conferenceId={paper.conference_id} version={paper.current_version} bucket="copyright-forms" role="copyright" label="Signed copyright form (PDF)" accept="application/pdf" />
                  <ActionForm action={submitCameraReady} submit="Submit camera-ready" variant="accent">
                    <input type="hidden" name="paper_id" value={id} />
                    <Field label="Final title"><Input name="title" defaultValue={paper.title} required /></Field>
                    <Field label="Final abstract"><Textarea name="abstract" defaultValue={paper.abstract ?? ''} rows={5} required /></Field>
                    <Field label="Final keywords"><Input name="keywords" defaultValue={paper.keywords.join(', ')} /></Field>
                    <AuthorsEditor initial={initialAuthors} />
                    <Field label="Funding declaration"><Textarea name="funding" defaultValue={paper.funding_details ?? ''} rows={2} /></Field>
                    <label className="flex gap-2 text-sm"><input type="checkbox" name="consent" required />All authors consent to publication of this paper in the conference proceedings.</label>
                  </ActionForm>
                </>)}
                {pub && <div className="rounded-md bg-muted p-3 text-sm"><b>Publication:</b> {pub.publication_identifier} {pub.doi && <>· DOI {pub.doi}</>} {pub.page_start && <>· pp. {pub.page_start}–{pub.page_end}</>}
                  <a className="ml-2 text-brand underline" href={`/api/papers/${id}/publication-letter`}>Publication confirmation letter</a></div>}
              </CardContent></Card>
          )}

          <Card><CardHeader><CardTitle>Paper details</CardTitle>{!editable && <CardDescription>Locked in the current status.</CardDescription>}</CardHeader><CardContent>
            <ActionForm action={updatePaper} submit="Save changes" hideSubmit={!editable}>
              <input type="hidden" name="paper_id" value={id} />
              <fieldset disabled={!editable} className="space-y-4">
                <Field label="Title"><Input name="title" defaultValue={paper.title} required /></Field>
                <Field label="Abstract"><Textarea name="abstract" defaultValue={paper.abstract ?? ''} rows={6} required /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Track"><Select name="track_id" defaultValue={paper.track_id ?? ''}>{(tracks ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></Field>
                  <Field label="Paper type"><Input name="paper_type" defaultValue={paper.paper_type} /></Field>
                </div>
                <Field label="Keywords"><Input name="keywords" defaultValue={paper.keywords.join(', ')} /></Field>
                <AuthorsEditor initial={initialAuthors} disabled={!editable} />
                <Field label="Funding"><Textarea name="funding_details" defaultValue={paper.funding_details ?? ''} rows={2} /></Field>
                <Field label="Conflict of interest"><Textarea name="coi_declaration" defaultValue={paper.coi_declaration ?? ''} rows={2} /></Field>
                <label className="flex gap-2 text-sm"><input type="checkbox" name="originality_declared" defaultChecked={paper.originality_declared} />Originality declaration</label>
                <label className="flex gap-2 text-sm"><input type="checkbox" name="copyright_declared" defaultChecked={paper.copyright_declared} />Copyright declaration</label>
              </fieldset>
            </ActionForm>
          </CardContent></Card>
        </div>

        <div className="space-y-6">
          <Card><CardHeader><CardTitle>Timeline</CardTitle></CardHeader><CardContent>
            <ol className="space-y-3 border-l border-border pl-4 text-sm">{(history ?? []).map((h) => <li key={h.id}><StatusBadge status={h.to_status} /><p className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}</p>{h.note && <p className="text-xs">{h.note}</p>}</li>)}</ol>
          </CardContent></Card>
          {paper.paper_code && <Card><CardContent className="pt-5"><a className={buttonVariants({ variant: 'outline', className: 'w-full' })} href={`/api/papers/${id}/receipt`}>Download submission receipt</a></CardContent></Card>}
          {owner && !['published', 'withdrawn', 'rejected'].includes(paper.status) && (
            <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">Withdraw this paper</summary>
              <form action={withdrawPaper} className="mt-2 space-y-2"><input type="hidden" name="paper_id" value={id} /><Textarea name="reason" placeholder="Reason" required /><Button variant="destructive" size="sm">Withdraw</Button></form></details>
          )}
        </div>
      </div>
    </>
  );
}
