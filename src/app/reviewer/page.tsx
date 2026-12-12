import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD, Empty } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { respondToAssignment } from './actions';

export default async function ReviewerHome() {
  const { supabase, user } = await requireUser('/reviewer');
  const { data } = await supabase.from('paper_reviewer_assignments')
    .select('id, status, due_at, round, created_at, papers(paper_code, title, conference_tracks(title)), conferences(acronym)')
    .eq('reviewer_id', user.id).order('created_at', { ascending: false });
  const rows = data ?? [];
  const open = rows.filter((r) => ['invited', 'accepted', 'in_progress'].includes(r.status));
  const done = rows.filter((r) => !['invited', 'accepted', 'in_progress'].includes(r.status));
  const row = (r: (typeof rows)[number], actions: boolean) => {
    const p = r.papers as unknown as { paper_code: string; title: string; conference_tracks: { title: string } | null };
    const overdue = r.due_at && +new Date(r.due_at) < Date.now() && actions;
    return (
      <TR key={r.id}><TD className="font-mono text-xs">{p?.paper_code}</TD>
        <TD><Link className="font-medium text-brand hover:underline" href={`/reviewer/${r.id}`}>{p?.title}</Link><p className="text-xs text-muted-foreground">{(r.conferences as unknown as { acronym: string })?.acronym} · {p?.conference_tracks?.title} · Round {r.round}</p></TD>
        <TD className={overdue ? 'font-semibold text-red-600' : ''}>{formatDate(r.due_at)}{overdue ? ' (overdue)' : ''}</TD><TD><StatusBadge status={r.status} /></TD>
        <TD className="text-right">{actions && r.status === 'invited' && (
          <form action={respondToAssignment} className="flex justify-end gap-2"><input type="hidden" name="assignment_id" value={r.id} />
            <Button size="sm" name="response" value="accept">Accept</Button><Button size="sm" variant="outline" name="response" value="decline">Decline</Button></form>)}</TD></TR>
    );
  };
  return (
    <>
      <PageTitle title="Assigned papers" description="You only see papers assigned to you. Reviews are double-blind; author identities are hidden." />
      {open.length === 0 ? <Empty title="No pending reviews" /> : <Table><THead><tr><TH>Paper</TH><TH>Title</TH><TH>Due</TH><TH>Status</TH><TH /></tr></THead><TBody>{open.map((r) => row(r, true))}</TBody></Table>}
      <h2 className="mb-3 mt-10 text-lg font-semibold text-brand">Review history</h2>
      {done.length === 0 ? <Empty title="No completed reviews yet" /> : <Table><THead><tr><TH>Paper</TH><TH>Title</TH><TH>Due</TH><TH>Status</TH><TH /></tr></THead><TBody>{done.map((r) => row(r, false))}</TBody></Table>}
    </>
  );
}
