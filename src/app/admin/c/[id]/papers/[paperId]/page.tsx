import { notFound } from 'next/navigation';
import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { SignedLink } from '@/components/signed-link';
import { AiPanel } from '@/components/ai-panel';
import { formatDate, formatDateTime, humanize } from '@/lib/utils';
import { PAPER_STATUSES } from '@/lib/types';
import { assignReviewer, removeAssignment, decidePaper, setPaperStatus, toggleReviewsReleased } from '../../../../actions';

export default async function AdminPaper({ params }: { params: Promise<{ id: string; paperId: string }> }) {
  const { id, paperId } = await params;
  const { supabase, isAdmin } = await requireConferenceStaff(id);
  const { data: p } = await supabase.from('papers').select('*, conference_tracks(title)').eq('id', paperId).eq('conference_id', id).maybeSingle();
  if (!p) notFound();
  const [{ data: authors }, { data: files }, { data: assignments }, { data: reviews }, { data: decisions }, { data: history }, { data: reviewerPool }, { data: screenings }, { data: conflicts }, { data: settings }] = await Promise.all([
    supabase.from('paper_authors').select('*, paper_affiliations(institution, department, country)').eq('paper_id', paperId).order('author_order'),
    supabase.from('paper_files').select('*, paper_versions(version_number, kind, response_to_reviewers)').eq('paper_id', paperId).order('created_at', { ascending: false }),
    supabase.from('paper_reviewer_assignments').select('*, profiles!paper_reviewer_assignments_reviewer_id_fkey(full_name, email)').eq('paper_id', paperId).order('created_at'),
    supabase.from('paper_reviews').select('*').eq('paper_id', paperId),
    supabase.from('paper_decisions').select('*, profiles!paper_decisions_decided_by_fkey(full_name)').eq('paper_id', paperId).order('created_at', { ascending: false }),
    supabase.from('paper_status_history').select('*').eq('paper_id', paperId).order('created_at', { ascending: false }),
    supabase.from('reviewer_profiles').select('user_id, profiles(full_name, email), reviewer_expertise(keyword)').eq('conference_id', id).eq('is_active', true),
    supabase.from('ai_screening_reports').select('*').eq('paper_id', paperId).order('created_at', { ascending: false }).limit(3),
    supabase.from('reviewer_conflicts').select('reviewer_id, reason').eq('paper_id', paperId),
    supabase.from('conference_settings').select('review_criteria').eq('conference_id', id).single(),
  ]);
  const criteria = (settings?.review_criteria ?? []) as { key: string; label: string }[];
  const conflicted = new Set((conflicts ?? []).map((c) => c.reviewer_id));
  const authorEmails = new Set((authors ?? []).map((a) => a.email));
  const eligible = (reviewerPool ?? []).filter((r) => !conflicted.has(r.user_id) && !authorEmails.has((r.profiles as unknown as { email: string })?.email));
  const recs = (reviews ?? []).filter((r) => r.is_submitted).map((r) => r.recommendation);
  const avg = (reviews ?? []).filter((r) => r.is_submitted && r.overall_score != null).reduce((a, r, _, arr) => a + Number(r.overall_score) / arr.length, 0);
  const due = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);

  return (
    <>
      <PageTitle title={p.title} description={`${p.paper_code} · ${(p.conference_tracks as { title: string } | null)?.title ?? ''} · ${p.paper_type} · submitted ${formatDate(p.submitted_at)}`} actions={<StatusBadge status={p.status} />} />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card><CardHeader><CardTitle>Submission</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
            <p className="whitespace-pre-wrap">{p.abstract}</p>
            <div className="flex flex-wrap gap-1">{p.keywords.map((k: string) => <Badge key={k}>{k}</Badge>)}</div>
            <Table><THead><tr><TH>#</TH><TH>Author</TH><TH>Affiliation</TH><TH /></tr></THead><TBody>{(authors ?? []).map((a) => (
              <TR key={a.id}><TD>{a.author_order}</TD><TD>{a.full_name}<p className="text-xs text-muted-foreground">{a.email}{a.orcid ? ` · ORCID ${a.orcid}` : ''}</p></TD>
                <TD className="text-xs">{(a.paper_affiliations ?? []).map((x: { institution: string; country: string | null }) => `${x.institution}${x.country ? `, ${x.country}` : ''}`).join('; ')}</TD>
                <TD>{a.is_corresponding && <Badge tone="blue">Corresponding</Badge>} {a.is_presenting && <Badge tone="amber">Presenting</Badge>}</TD></TR>))}</TBody></Table>
            <p><b>Funding:</b> {p.funding_details || '—'} · <b>COI:</b> {p.coi_declaration || '—'}</p>
            <div className="space-y-1">{(files ?? []).map((f) => <p key={f.id}><SignedLink bucket={f.bucket} path={f.storage_path}>{f.original_name}</SignedLink> <span className="text-xs text-muted-foreground">· {humanize(f.file_role)} · v{f.paper_versions?.version_number} · {formatDateTime(f.created_at)}</span></p>)}</div>
            {(files ?? []).filter((f) => f.paper_versions?.response_to_reviewers).slice(0, 1).map((f) => <div key={f.id} className="rounded bg-muted p-3"><b>Author response to reviewers (v{f.paper_versions.version_number}):</b><p className="whitespace-pre-wrap">{f.paper_versions.response_to_reviewers}</p></div>)}
          </CardContent></Card>

          <Card><CardHeader><CardTitle>Reviews</CardTitle><CardDescription>{recs.length} submitted · average overall {recs.length ? avg.toFixed(2) : '—'} · {recs.map(humanize).join(', ')}</CardDescription></CardHeader><CardContent className="space-y-4">
            {(reviews ?? []).length === 0 && <p className="text-sm text-muted-foreground">No reviews yet.</p>}
            {(reviews ?? []).map((r) => { const a = assignments?.find((x) => x.id === r.assignment_id); return (
              <div key={r.id} className="rounded-lg border border-border p-4 text-sm">
                <p className="font-semibold">{(a?.profiles as { full_name: string } | null)?.full_name} · {r.is_submitted ? <StatusBadge status={r.recommendation ?? 'pending'} /> : <Badge>Draft</Badge>} · overall {r.overall_score ?? '—'} {r.used_ai_assistance && <Badge tone="purple">AI-assisted (disclosed)</Badge>}</p>
                <div className="my-2 flex flex-wrap gap-2 text-xs">{criteria.map((c) => <span key={c.key} className="rounded bg-muted px-2 py-0.5">{c.label}: {r.scores?.[c.key] ?? '—'}</span>)}</div>
                <p className="whitespace-pre-wrap">{r.comments_to_author}</p>
                {r.confidential_comments && <p className="mt-2 rounded bg-amber-50 p-2 text-xs dark:bg-amber-950"><b>Confidential to PC:</b> {r.confidential_comments}</p>}
              </div>); })}
            {isAdmin && <form action={toggleReviewsReleased.bind(null, id, paperId, !p.reviews_released)}><Button size="sm" variant="outline">{p.reviews_released ? 'Hide reviews from authors' : 'Release reviews to authors'}</Button></form>}
          </CardContent></Card>

          {isAdmin && (
            <Card><CardHeader><CardTitle>Final decision</CardTitle><CardDescription>Decisions are made by the programme committee, never by AI. Overriding the reviewer majority requires a written justification. Every decision is timestamped and audit-logged.</CardDescription></CardHeader>
              <CardContent><ActionForm action={decidePaper.bind(null, id, paperId)} submit="Record decision & notify author" variant="accent">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Decision"><Select name="decision" required><option value="accepted">Accept</option><option value="conditionally_accepted">Conditionally accept</option><option value="revision_required">Revision required</option><option value="rejected">Reject</option></Select></Field>
                  <label className="mt-6 flex items-center gap-2 text-sm"><input type="checkbox" name="release" defaultChecked />Release reviewer comments to authors</label>
                </div>
                <Field label="Justification / note to file"><Textarea name="justification" rows={3} /></Field>
              </ActionForm>
              {(decisions ?? []).length > 0 && <div className="mt-4 space-y-1 text-xs">{decisions!.map((d) => <p key={d.id}>{formatDateTime(d.created_at)} — <b>{humanize(d.decision)}</b> by {(d.profiles as { full_name: string } | null)?.full_name}{d.overrides_reviewers ? ' (override)' : ''}{d.justification ? `: ${d.justification}` : ''}</p>)}</div>}
              </CardContent></Card>
          )}
        </div>

        <div className="space-y-6">
          <Card><CardHeader><CardTitle>Reviewers</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
            {(assignments ?? []).map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-2 border-b border-border pb-2">
                <div><p className="font-medium">{(a.profiles as { full_name: string } | null)?.full_name}</p><p className="text-xs text-muted-foreground">Round {a.round} · due {formatDate(a.due_at)} · reminders {a.reminder_count}</p><StatusBadge status={a.status} />{a.ai_recommended && <Badge tone="purple" className="ml-1">AI-suggested</Badge>}</div>
                {isAdmin && !['completed', 'withdrawn'].includes(a.status) && <form action={removeAssignment.bind(null, id, paperId, a.id)}><Button size="sm" variant="ghost">Withdraw</Button></form>}
              </div>))}
            {isAdmin && (
              <ActionForm action={assignReviewer.bind(null, id, paperId)} submit="Assign reviewer">
                <Field label="Reviewer"><Select name="reviewer_id" required>{eligible.map((r) => { const pr = r.profiles as unknown as { full_name: string; email: string }; return <option key={r.user_id} value={r.user_id}>{pr?.full_name} — {(r.reviewer_expertise ?? []).map((e: { keyword: string }) => e.keyword).slice(0, 3).join(', ')}</option>; })}</Select></Field>
                <div className="grid grid-cols-2 gap-2"><Field label="Due"><Input type="date" name="due_at" defaultValue={due} /></Field><Field label="Round"><Input type="number" name="round" defaultValue={1} min={1} /></Field></div>
                {conflicted.size > 0 && <p className="text-xs text-muted-foreground">{conflicted.size} reviewer(s) excluded for declared conflicts.</p>}
              </ActionForm>
            )}
          </CardContent></Card>
          {isAdmin && <AiPanel endpoint="/api/ai/recommend-reviewers" body={{ paperId }} title="AI reviewer suggestions" description="Ranks reviewers in the pool by expertise similarity to the title, abstract, keywords and track. Admin approval is required — assign manually above." button="Suggest reviewers" />}
          <AiPanel endpoint="/api/ai/screen" body={{ paperId }} title="AI initial screening" description="Checks completeness, structure, references and scope fit. Advisory only — never used to reject a paper automatically." button="Run screening" />
          <AiPanel endpoint="/api/ai/metadata" body={{ paperId }} title="AI metadata extraction" description="Extracts title, abstract, keywords, authors and affiliations from the PDF for comparison with the submitted metadata. Nothing is saved automatically." button="Extract metadata" />
          {(screenings ?? []).length > 0 && <Card><CardHeader><CardTitle>Previous AI reports</CardTitle></CardHeader><CardContent className="text-xs">{screenings!.map((s) => <p key={s.id}>{formatDateTime(s.created_at)} · {s.kind} · {s.provider}/{s.model} — {(s.report as { summary?: string })?.summary ?? ''}</p>)}</CardContent></Card>}
          <Card><CardHeader><CardTitle>Manual status change</CardTitle></CardHeader><CardContent>
            <ActionForm action={setPaperStatus.bind(null, id, paperId)} submit="Update status" variant="outline">
              <Select name="status" defaultValue={p.status}>{PAPER_STATUSES.map((x) => <option key={x} value={x}>{humanize(x)}</option>)}</Select><Input name="note" placeholder="Reason (logged)" />
            </ActionForm></CardContent></Card>
          <Card><CardHeader><CardTitle>History</CardTitle></CardHeader><CardContent><ol className="space-y-1 text-xs">{(history ?? []).map((h) => <li key={h.id}>{formatDateTime(h.created_at)} — {humanize(h.from_status ?? 'new')} → <b>{humanize(h.to_status)}</b>{h.note ? ` (${h.note})` : ''}</li>)}</ol></CardContent></Card>
        </div>
      </div>
    </>
  );
}
