import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { resolveConference } from '@/lib/resolve';
import { getDates, getSettings, windowState } from '@/lib/conference';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { ActionForm } from '@/components/action-form';
import { AuthorsEditor } from '@/components/authors-editor';
import { formatDateTime } from '@/lib/utils';
import { createPaperDraft } from '../actions';

export default async function Submit({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { supabase, user } = await requireUser('/dashboard/submit');
  const { conference: c } = await resolveConference((await searchParams).c);
  if (!c) return <PageTitle title="Submit paper" description="No active conference." />;
  const [dates, settings, { data: tracks }, { data: me }] = await Promise.all([getDates(c.id), getSettings(c.id),
    supabase.from('conference_tracks').select('id, title').eq('conference_id', c.id).eq('is_active', true).order('display_order'),
    supabase.from('profiles').select('full_name, institution, department, country, orcid').eq('id', user.id).single()]);
  const w = windowState(dates, settings);
  const deadline = dates.find((d) => d.date_key === 'submission_deadline');
  if (!w.submissionOpen) return <PageTitle title={`Submit to ${c.acronym}`} description="The submission window is closed." />;
  return (
    <>
      <PageTitle title={`Submit a paper to ${c.acronym}`} description={deadline ? `Deadline: ${formatDateTime(deadline.date_value)} IST. Step 1 of 2 — paper details. You will upload the PDF next.` : undefined} />
      <Card><CardContent className="pt-5">
        <ActionForm action={createPaperDraft} submit="Save draft & continue to upload">
          <input type="hidden" name="conference_id" value={c.id} />
          <Field label="Paper title"><Input name="title" required maxLength={300} /></Field>
          <Field label="Abstract" hint="150–300 words recommended"><Textarea name="abstract" required rows={7} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Track"><Select name="track_id" required>{(tracks ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select></Field>
            <Field label="Paper type"><Select name="paper_type"><option>Full Paper</option><option>Short Paper</option><option>Poster</option><option>Extended Abstract</option></Select></Field>
          </div>
          <Field label="Keywords" hint="At least 3, comma-separated"><Input name="keywords" required /></Field>
          <div><p className="mb-2 text-sm font-medium">Authors (in publication order)</p>
            <AuthorsEditor initial={[{ full_name: me?.full_name ?? '', email: user.email ?? '', institution: me?.institution ?? '', department: me?.department ?? '', country: me?.country ?? '', orcid: me?.orcid ?? '', is_corresponding: true, is_presenting: true }]} /></div>
          <Field label="Funding details (optional)"><Textarea name="funding_details" rows={2} /></Field>
          <Field label="Conflict-of-interest declaration" hint="Declare any competing interests, or write 'None'."><Textarea name="coi_declaration" rows={2} required /></Field>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="originality_declared" required className="mt-1" />I declare this work is original, has not been published, and is not under review elsewhere.</label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="copyright_declared" required className="mt-1" />I confirm all authors agree to the submission and I will transfer copyright as required if accepted.</label>
          <p className="text-xs text-muted-foreground">See the <Link className="underline" href={`/c/${c.slug}/guidelines`}>submission guidelines</Link>. Remove author names from the PDF for double-blind review.</p>
        </ActionForm>
      </CardContent></Card>
    </>
  );
}
