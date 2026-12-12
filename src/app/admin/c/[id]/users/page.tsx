import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { grantRole, revokeRole } from '../../../actions';

export default async function Users({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireConferenceStaff(id, true);
  const [{ data: roles }, { data: load }, { data: expertise }] = await Promise.all([
    supabase.from('user_roles').select('id, role, user_id, profiles!user_roles_user_id_fkey(full_name, email, institution, research_interests)').eq('conference_id', id).order('role'),
    supabase.from('paper_reviewer_assignments').select('reviewer_id, status').eq('conference_id', id),
    supabase.from('reviewer_profiles').select('user_id, max_load, reviewer_expertise(keyword)').eq('conference_id', id),
  ]);
  const stat = (uid: string) => { const l = (load ?? []).filter((x) => x.reviewer_id === uid); return { open: l.filter((x) => ['invited', 'accepted', 'in_progress'].includes(x.status)).length, done: l.filter((x) => x.status === 'completed').length }; };
  return (
    <>
      <PageTitle title="Reviewers & roles" description="Conference admins manage everything; editors handle publication; reviewers see only assigned papers." />
      <Card className="mb-8"><CardHeader><CardTitle>Grant a role</CardTitle><CardDescription>If the person has no account, they receive an invitation email.</CardDescription></CardHeader><CardContent>
        <ActionForm action={grantRole.bind(null, id)} submit="Grant role">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Email"><Input type="email" name="email" required /></Field>
            <Field label="Role"><Select name="role"><option value="reviewer">Reviewer</option><option value="editor">Publication / editorial team</option><option value="conference_admin">Conference admin</option></Select></Field>
            <Field label="Reviewer expertise keywords" hint="Comma-separated; used for AI matching"><Input name="keywords" /></Field>
          </div>
        </ActionForm></CardContent></Card>
      <Table><THead><tr><TH>Person</TH><TH>Role</TH><TH>Expertise</TH><TH>Open / completed reviews</TH><TH /></tr></THead>
        <TBody>{(roles ?? []).map((r) => { const p = r.profiles as unknown as { full_name: string; email: string; institution: string | null; research_interests: string[] }; const st = stat(r.user_id);
          const kw = (expertise ?? []).find((e) => e.user_id === r.user_id)?.reviewer_expertise?.map((x: { keyword: string }) => x.keyword) ?? [];
          return (
            <TR key={r.id}><TD>{p?.full_name}<p className="text-xs text-muted-foreground">{p?.email} · {p?.institution}</p></TD><TD><Badge tone={r.role === 'conference_admin' ? 'red' : r.role === 'editor' ? 'purple' : 'blue'}>{r.role.replace('_', ' ')}</Badge></TD>
              <TD className="text-xs">{[...kw, ...(p?.research_interests ?? [])].slice(0, 6).join(', ')}</TD><TD>{r.role === 'reviewer' ? `${st.open} / ${st.done}` : ''}</TD>
              <TD>{r.user_id !== user.id && <form action={revokeRole.bind(null, id, r.id)}><Button size="sm" variant="ghost">Revoke</Button></form>}</TD></TR>);
        })}</TBody></Table>
    </>
  );
}
