import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Select, Textarea, Input } from '@/components/ui/input';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { ActionForm } from '@/components/action-form';
import { SignedLink } from '@/components/signed-link';
import { Button } from '@/components/ui/button';
import { AiPanel } from '@/components/ai-panel';
import { formatDate } from '@/lib/utils';
import { submitReview, declareConflict } from '../actions';

type Criterion = { key: string; label: string; max: number };

export default async function ReviewPage({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  const { supabase, user } = await requireUser();
  const { data: a } = await supabase.from('paper_reviewer_assignments').select('*, papers(*)').eq('id', assignmentId).eq('reviewer_id', user.id).maybeSingle();
  if (!a) notFound();
  const paper = a.papers;
  const [{ data: files }, { data: settings }, { data: review }] = await Promise.all([
    supabase.from('paper_files').select('*').eq('paper_id', paper.id).in('file_role', ['manuscript', 'supplementary']).order('created_at', { ascending: false }),
    supabase.from('conference_settings').select('review_criteria').eq('conference_id', a.conference_id).single(),
    supabase.from('paper_reviews').select('*').eq('assignment_id', a.id).maybeSingle(),
  ]);
  const criteria = (settings?.review_criteria ?? []) as Criterion[];
  const locked = review?.is_submitted || ['declined', 'withdrawn'].includes(a.status);
  const manuscript = files?.find((f) => f.file_role === 'manuscript');
  return (
    <>
      <PageTitle title={paper.title} description={`${paper.paper_code} · Round ${a.round} · Due ${formatDate(a.due_at)}`} actions={<StatusBadge status={a.status} />} />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card><CardHeader><CardTitle>Abstract</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
            <p className="whitespace-pre-wrap">{paper.abstract}</p>
            <div className="flex flex-wrap gap-1">{paper.keywords.map((k: string) => <Badge key={k}>{k}</Badge>)}</div>
            <div className="flex flex-wrap gap-4">{(files ?? []).map((f) => <SignedLink key={f.id} bucket={f.bucket} path={f.storage_path}>{f.file_role === 'manuscript' ? 'Download manuscript' : f.original_name}</SignedLink>)}</div>
          </CardContent></Card>

          <Card><CardHeader><CardTitle>Review form</CardTitle><CardDescription>{locked ? 'This review has been submitted and is read-only.' : 'Scores and comments to authors are shared anonymously with the authors when released. Confidential comments go to the editors only.'}</CardDescription></CardHeader>
            <CardContent>
              <ActionForm action={submitReview} submit="Submit review" hideSubmit={locked}>
                <input type="hidden" name="assignment_id" value={a.id} />
                <input type="hidden" name="criteria_keys" value={criteria.map((c) => c.key).join(',')} />
                <fieldset disabled={locked} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {criteria.map((c) => (
                      <Field key={c.key} label={`${c.label} (0–${c.max})`}><Input type="number" name={`score_${c.key}`} min={0} max={c.max} step={1} required defaultValue={review?.scores?.[c.key] ?? ''} /></Field>
                    ))}
                    <Field label="Overall score (0–10)"><Input type="number" name="overall_score" min={0} max={10} step={0.5} required defaultValue={review?.overall_score ?? ''} /></Field>
                    <Field label="Recommendation"><Select name="recommendation" defaultValue={review?.recommendation ?? ''} required><option value="" disabled>Choose…</option>
                      <option value="accept">Accept</option><option value="minor_revision">Minor revision</option><option value="major_revision">Major revision</option><option value="reject">Reject</option></Select></Field>
                  </div>
                  <Field label="Comments to authors"><Textarea name="comments_to_author" rows={10} required defaultValue={review?.comments_to_author ?? ''} /></Field>
                  <Field label="Confidential comments to the programme committee"><Textarea name="confidential_comments" rows={4} defaultValue={review?.confidential_comments ?? ''} /></Field>
                  <label className="flex gap-2 text-sm"><input type="checkbox" name="used_ai" defaultChecked={review?.used_ai_assistance} />I used the AI review assistant (disclosure). My judgement and text are my own.</label>
                </fieldset>
              </ActionForm>
            </CardContent></Card>
        </div>
        <div className="space-y-6">
          {!locked && manuscript && <AiPanel endpoint="/api/ai/review-assist" body={{ assignmentId: a.id }} title="AI review assistant" description="Summarises the manuscript and suggests questions. Advisory only — it does not score or recommend, and must not replace your independent judgement." />}
          {!locked && (
            <Card><CardHeader><CardTitle>Conflict of interest</CardTitle><CardDescription>Declare a conflict if you know the authors, collaborate with them, or share an institution.</CardDescription></CardHeader>
              <CardContent><form action={declareConflict} className="space-y-2"><input type="hidden" name="assignment_id" value={a.id} /><Textarea name="reason" placeholder="Nature of the conflict" required /><Button variant="destructive" size="sm">Declare conflict & decline</Button></form></CardContent></Card>
          )}
        </div>
      </div>
    </>
  );
}
