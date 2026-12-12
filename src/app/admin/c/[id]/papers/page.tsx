import Link from 'next/link';
import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Input, Select } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD, Empty } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { PAPER_STATUSES } from '@/lib/types';

const QUICK: [string, string[]][] = [
  ['Awaiting reviewers', ['submitted', 'initial_screening', 'revised_submitted']], ['In review', ['reviewer_assigned', 'review_in_progress', 'under_review', 're_review']],
  ['Awaiting decision', ['review_in_progress']], ['Revision', ['revision_required']], ['Accepted', ['accepted', 'conditionally_accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready']],
  ['Rejected', ['rejected']], ['Published', ['published']],
];

export default async function Papers({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const sp = await searchParams;
  const { supabase } = await requireConferenceStaff(id);
  const [{ data: tracks }, { data: reviewers }] = await Promise.all([
    supabase.from('conference_tracks').select('id, title').eq('conference_id', id).order('display_order'),
    supabase.from('user_roles').select('user_id, profiles!user_roles_user_id_fkey(full_name, email)').eq('conference_id', id).eq('role', 'reviewer'),
  ]);
  let q = supabase.from('papers').select('id, paper_code, title, status, submitted_at, decided_at, track_id, conference_tracks(title), paper_authors(full_name, email, author_order, paper_affiliations(institution)), paper_reviewer_assignments(status, reviewer_id)')
    .eq('conference_id', id).neq('status', 'draft').order('paper_code');
  if (sp.status) q = q.in('status', sp.status.split(','));
  if (sp.track) q = q.eq('track_id', sp.track);
  if (sp.from) q = q.gte('submitted_at', sp.from);
  if (sp.to) q = q.lte('submitted_at', `${sp.to}T23:59:59`);
  if (sp.accepted_from) q = q.gte('decided_at', sp.accepted_from);
  if (sp.q) { const t = sp.q.replace(/[%,()]/g, ''); q = q.or(`title.ilike.%${t}%,paper_code.ilike.%${t}%`); }
  const { data } = await q;
  let papers = data ?? [];
  if (sp.author) { const a = sp.author.toLowerCase(); papers = papers.filter((p) => p.paper_authors.some((x: { full_name: string; email: string; paper_affiliations: { institution: string }[] }) => x.full_name.toLowerCase().includes(a) || x.email.includes(a) || x.paper_affiliations.some((af) => af.institution.toLowerCase().includes(a)))); }
  if (sp.reviewer) papers = papers.filter((p) => p.paper_reviewer_assignments.some((x: { reviewer_id: string }) => x.reviewer_id === sp.reviewer));
  return (
    <>
      <PageTitle title="Papers & review" description={`${papers.length} papers shown`} actions={<a className="text-sm text-brand underline" href={`/api/export/papers?conference=${id}&format=xlsx`}>Export Excel</a>} />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">{QUICK.map(([l, st]) => <Link key={l} href={`?status=${st.join(',')}`} className="rounded-full border border-border px-3 py-1 hover:bg-muted">{l}</Link>)}
        <Link href="?" className="rounded-full px-3 py-1 text-muted-foreground">Clear</Link></div>
      <form className="mb-6 grid gap-2 md:grid-cols-4">
        <Input name="q" defaultValue={sp.q} placeholder="Paper ID or title" />
        <Input name="author" defaultValue={sp.author} placeholder="Author, email or institution" />
        <Select name="track" defaultValue={sp.track ?? ''}><option value="">All tracks</option>{(tracks ?? []).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</Select>
        <Select name="status" defaultValue={sp.status ?? ''}><option value="">All statuses</option>{PAPER_STATUSES.filter((x) => x !== 'draft').map((x) => <option key={x} value={x}>{x.replace(/_/g, ' ')}</option>)}</Select>
        <Select name="reviewer" defaultValue={sp.reviewer ?? ''}><option value="">Any reviewer</option>{(reviewers ?? []).map((r) => <option key={r.user_id} value={r.user_id}>{(r.profiles as unknown as { full_name: string })?.full_name}</option>)}</Select>
        <Input type="date" name="from" defaultValue={sp.from} title="Submitted from" /><Input type="date" name="to" defaultValue={sp.to} title="Submitted to" />
        <Button variant="outline">Apply filters</Button>
      </form>
      {papers.length === 0 ? <Empty title="No papers match" /> : (
        <Table><THead><tr><TH>Paper ID</TH><TH>Title</TH><TH>First author</TH><TH>Track</TH><TH>Reviews</TH><TH>Status</TH><TH>Submitted</TH></tr></THead>
          <TBody>{papers.map((p) => {
            const first = [...p.paper_authors].sort((a: { author_order: number }, b: { author_order: number }) => a.author_order - b.author_order)[0];
            const asg = p.paper_reviewer_assignments.filter((a: { status: string }) => a.status !== 'withdrawn' && a.status !== 'declined');
            return (
              <TR key={p.id}><TD className="font-mono text-xs">{p.paper_code}</TD>
                <TD><Link className="font-medium text-brand hover:underline" href={`/admin/c/${id}/papers/${p.id}`}>{p.title}</Link></TD>
                <TD>{first?.full_name}<p className="text-xs text-muted-foreground">{first?.paper_affiliations?.[0]?.institution}</p></TD>
                <TD className="text-xs">{(p.conference_tracks as unknown as { title: string })?.title}</TD>
                <TD>{asg.filter((a: { status: string }) => a.status === 'completed').length}/{asg.length}</TD>
                <TD><StatusBadge status={p.status} /></TD><TD>{formatDate(p.submitted_at, { day: 'numeric', month: 'short' })}</TD></TR>);
          })}</TBody></Table>
      )}
    </>
  );
}
