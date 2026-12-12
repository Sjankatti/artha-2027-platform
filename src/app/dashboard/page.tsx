import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD, Empty } from '@/components/ui/table';
import { buttonVariants } from '@/components/ui/button';
import { formatDate, money } from '@/lib/utils';

export default async function Overview() {
  const { supabase, user } = await requireUser();
  const [{ data: profile }, { data: regs }, { data: papers }, { data: announcements }] = await Promise.all([
    supabase.from('profiles').select('full_name, institution').eq('id', user.id).single(),
    supabase.from('registrations').select('id, registration_code, status, payment_status, fee_amount, currency, conferences(acronym, slug)').eq('user_id', user.id),
    supabase.from('papers').select('id, paper_code, title, status, updated_at, conferences(acronym)').order('updated_at', { ascending: false }),
    supabase.from('announcements').select('*').eq('is_active', true).limit(3),
  ]);
  return (
    <>
      <PageTitle title={`Welcome${profile?.full_name ? `, ${profile.full_name}` : ''}`} description={profile?.institution ?? 'Complete your profile to speed up registration and submission.'}
        actions={<><Link href="/dashboard/submit" className={buttonVariants()}>Submit a paper</Link><Link href="/dashboard/register" className={buttonVariants({ variant: 'outline' })}>Register</Link></>} />
      {(announcements ?? []).map((a) => <p key={a.id} className="mb-4 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950"><b>{a.title}</b> {a.body}</p>)}
      <div className="grid gap-6">
        <Card><CardHeader><CardTitle>My papers</CardTitle></CardHeader><CardContent>
          {(papers ?? []).length === 0 ? <Empty title="No papers yet">Start a new submission from <Link className="text-brand underline" href="/dashboard/submit">Submit paper</Link>.</Empty> : (
            <Table><THead><tr><TH>Paper ID</TH><TH>Title</TH><TH>Conference</TH><TH>Status</TH><TH>Updated</TH></tr></THead>
              <TBody>{papers!.map((p) => (
                <TR key={p.id}><TD className="font-mono text-xs">{p.paper_code ?? 'Draft'}</TD><TD><Link className="font-medium text-brand hover:underline" href={`/dashboard/papers/${p.id}`}>{p.title}</Link></TD>
                  <TD>{(p.conferences as unknown as { acronym: string })?.acronym}</TD><TD><StatusBadge status={p.status} /></TD><TD>{formatDate(p.updated_at)}</TD></TR>))}
              </TBody></Table>)}
        </CardContent></Card>
        <Card><CardHeader><CardTitle>My registrations</CardTitle></CardHeader><CardContent>
          {(regs ?? []).length === 0 ? <Empty title="Not registered yet" /> : (
            <Table><THead><tr><TH>Registration ID</TH><TH>Conference</TH><TH>Fee</TH><TH>Status</TH><TH>Payment</TH><TH /></tr></THead>
              <TBody>{regs!.map((r) => (
                <TR key={r.id}><TD className="font-mono text-xs">{r.registration_code}</TD><TD>{(r.conferences as unknown as { acronym: string })?.acronym}</TD><TD>{money(r.fee_amount, r.currency)}</TD>
                  <TD><StatusBadge status={r.status} /></TD><TD><StatusBadge status={r.payment_status} /></TD>
                  <TD className="space-x-3 text-right"><Link className="text-brand underline" href={`/dashboard/register?c=${(r.conferences as unknown as { slug: string })?.slug}`}>Manage</Link>
                    <a className="text-brand underline" href={`/api/registrations/${r.id}/receipt`}>Receipt</a></TD></TR>))}
              </TBody></Table>)}
        </CardContent></Card>
      </div>
    </>
  );
}
