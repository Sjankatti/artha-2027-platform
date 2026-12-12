import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Textarea, Select } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { ActionForm } from '@/components/action-form';
import { SignedLink } from '@/components/signed-link';
import { FileUploadToField } from './upload-field';
import { humanize } from '@/lib/utils';
import { saveProceedings, verifyCameraReady, publishPaper } from '../../../actions';

export default async function Publication({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceStaff(id);
  const [{ data: procs }, { data: cr }, { data: sections }] = await Promise.all([
    supabase.from('proceedings').select('*, publication_volumes(*)').eq('conference_id', id).order('created_at'),
    supabase.from('camera_ready_submissions').select('*, papers(id, paper_code, title, status, track_id, conference_tracks(title), paper_files(id, file_role, bucket, storage_path, original_name), copyright_forms(id, verified, storage_path), published_papers(publication_identifier, doi, page_start, page_end))').eq('conference_id', id),
    supabase.from('publication_sections').select('id, title').eq('conference_id', id).order('display_order'),
  ]);
  const p = procs?.[0];
  return (
    <>
      <PageTitle title="Publication management" description="Verify camera-ready submissions and copyright, assign identifiers/DOIs/pages, and publish to the proceedings page." actions={<a className="text-sm text-brand underline" href={`/api/export/publication?conference=${id}&format=xlsx`}>Export metadata</a>} />
      <Card className="mb-8"><CardHeader><CardTitle>Proceedings</CardTitle><CardDescription>Only state indexing (Scopus, Web of Science, etc.) after written confirmation from the publisher or indexing service.</CardDescription></CardHeader><CardContent>
        <ActionForm action={saveProceedings.bind(null, id)} submit="Save proceedings">
          {p && <input type="hidden" name="id" value={p.id} />}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Title" className="sm:col-span-3"><Input name="title" defaultValue={p?.title ?? ''} required /></Field>
            <Field label="Publisher"><Input name="publisher" defaultValue={p?.publisher ?? ''} /></Field>
            <Field label="ISBN"><Input name="isbn" defaultValue={p?.isbn ?? ''} /></Field>
            <Field label="ISSN"><Input name="issn" defaultValue={p?.issn ?? ''} /></Field>
            <Field label="DOI prefix"><Input name="doi_prefix" defaultValue={p?.doi_prefix ?? ''} /></Field>
            <Field label="Year"><Input type="number" name="publication_year" defaultValue={p?.publication_year ?? ''} /></Field>
            <Field label="Publication date"><Input type="date" name="publication_date" defaultValue={p?.publication_date ?? ''} /></Field>
            {!p && <><Field label="Volume"><Input name="volume" /></Field><Field label="Issue"><Input name="issue" /></Field></>}
          </div>
          <Field label="Indexing statement (verified only)"><Textarea name="indexing_statement" defaultValue={p?.indexing_statement ?? ''} rows={2} /></Field>
          <FileUploadToField conferenceId={id} name="full_pdf_path" initial={p?.full_pdf_path} label="Full proceedings PDF" />
          <label className="flex gap-2 text-sm"><input type="checkbox" name="is_published" defaultChecked={p?.is_published} />Show proceedings on the public website</label>
        </ActionForm>
        {p?.publication_volumes?.length > 0 && <p className="mt-3 text-sm text-muted-foreground">Volumes: {p.publication_volumes.map((v: { volume: string; issue: string | null }) => `Vol. ${v.volume}${v.issue ? ` (${v.issue})` : ''}`).join(', ')}</p>}
      </CardContent></Card>

      <h2 className="mb-4 text-xl font-semibold text-brand">Accepted papers ({cr?.length ?? 0})</h2>
      <div className="space-y-4">
        {(cr ?? []).map((c) => { const paper = c.papers; const pub = paper?.published_papers?.[0] ?? paper?.published_papers;
          const finalPdf = paper?.paper_files?.find((f: { file_role: string }) => f.file_role === 'camera_ready_pdf');
          return (
            <Card key={c.id}><CardHeader><CardTitle className="text-base">{paper?.paper_code} · {c.final_title ?? paper?.title}</CardTitle>
              <CardDescription><StatusBadge status={paper?.status} /> · camera-ready: {humanize(c.status)} · {paper?.conference_tracks?.title}</CardDescription></CardHeader>
              <CardContent className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-2 text-sm">
                  <p><b>Final authors:</b> {Array.isArray(c.final_authors) ? c.final_authors.map((a: { full_name: string }) => a.full_name).join(', ') : '—'}</p>
                  <p><b>Consent:</b> {c.publication_consent ? 'Yes' : 'No'} · <b>Funding:</b> {c.funding_declaration || '—'}</p>
                  <div className="space-y-1">{(paper?.paper_files ?? []).filter((f: { file_role: string }) => f.file_role.startsWith('camera_ready') || f.file_role === 'copyright').map((f: { id: string; bucket: string; storage_path: string; original_name: string; file_role: string }) => <p key={f.id}><SignedLink bucket={f.bucket} path={f.storage_path}>{f.original_name}</SignedLink> <span className="text-xs text-muted-foreground">{humanize(f.file_role)}</span></p>)}</div>
                  <ActionForm action={verifyCameraReady.bind(null, id, paper?.id)} submit="Save verification" variant="outline">
                    <label className="flex gap-2"><input type="checkbox" name="files_verified" defaultChecked={c.files_verified} />Files verified (template, pages, fonts)</label>
                    <label className="flex gap-2"><input type="checkbox" name="metadata_verified" defaultChecked={c.metadata_verified} />Author metadata verified</label>
                    <label className="flex gap-2"><input type="checkbox" name="copyright_verified" defaultChecked={paper?.copyright_forms?.some((x: { verified: boolean }) => x.verified)} disabled={!paper?.copyright_forms?.length} />Copyright form verified {!paper?.copyright_forms?.length && '(not uploaded)'}</label>
                    <label className="flex gap-2"><input type="checkbox" name="return" />Return to author for corrections</label>
                    <Textarea name="notes" placeholder="Notes to author / file" defaultValue={c.verifier_notes ?? ''} rows={2} />
                  </ActionForm>
                </div>
                <div>
                  {pub && <p className="mb-2 rounded bg-emerald-50 p-2 text-sm dark:bg-emerald-950">Published as {pub.publication_identifier} {pub.doi && `· DOI ${pub.doi}`} {pub.page_start && `· pp. ${pub.page_start}–${pub.page_end}`}</p>}
                  <ActionForm action={publishPaper.bind(null, id, paper?.id)} submit={pub ? 'Update publication' : 'Publish paper'}>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Publication ID"><Input name="identifier" defaultValue={pub?.publication_identifier ?? paper?.paper_code} /></Field>
                      <Field label="DOI"><Input name="doi" defaultValue={pub?.doi ?? ''} placeholder="10.xxxx/…" /></Field>
                      <Field label="First page"><Input type="number" name="page_start" defaultValue={pub?.page_start ?? ''} /></Field>
                      <Field label="Last page"><Input type="number" name="page_end" defaultValue={pub?.page_end ?? ''} /></Field>
                      <Field label="Section"><Select name="section_id"><option value="">—</option>{(sections ?? []).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</Select></Field>
                      <Field label="Published on"><Input type="date" name="published_on" /></Field>
                    </div>
                    <input type="hidden" name="pdf_path" value={finalPdf ? `${finalPdf.bucket}:${finalPdf.storage_path}` : ''} />
                    <label className="flex gap-2 text-sm"><input type="checkbox" name="is_public" defaultChecked />Public on proceedings page</label>
                  </ActionForm>
                </div>
              </CardContent></Card>);
        })}
      </div>
    </>
  );
}
