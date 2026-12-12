import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD, Empty } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { SignedLink } from '@/components/signed-link';
import { money, formatDateTime } from '@/lib/utils';
import { verifyPayment, setRegistrationStatus, importRegistrations } from '../../../actions';

export default async function Registrations({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const { id } = await params; const sp = await searchParams;
  const { supabase } = await requireConferenceStaff(id, true);
  const page = Math.max(1, Number(sp.page ?? 1)); const size = 50;
  let q = supabase.from('registrations').select('*, registration_categories(name)', { count: 'exact' }).eq('conference_id', id).order('created_at', { ascending: false }).range((page - 1) * size, page * size - 1);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.q) { const t = sp.q.replace(/[%,()]/g, ''); q = q.or(`full_name.ilike.%${t}%,email.ilike.%${t}%,registration_code.ilike.%${t}%,institution.ilike.%${t}%`); }
  const [{ data: regs, count }, { data: pending }] = await Promise.all([q,
    supabase.from('registration_payments').select('*, registrations(full_name, registration_code, fee_amount, currency)').eq('conference_id', id).eq('status', 'submitted').order('created_at')]);
  return (
    <>
      <PageTitle title="Registrations & payments" description={`${count ?? 0} registrations`} actions={<a className="text-sm text-brand underline" href={`/api/export/registrations?conference=${id}&format=xlsx`}>Export Excel</a>} />
      <Card className="mb-8"><CardHeader><CardTitle>Payments awaiting verification ({pending?.length ?? 0})</CardTitle></CardHeader><CardContent>
        {(pending ?? []).length === 0 ? <Empty title="Nothing to verify" /> : (
          <Table><THead><tr><TH>Registrant</TH><TH>Amount</TH><TH>Method / reference</TH><TH>Proof</TH><TH>Submitted</TH><TH /></tr></THead>
            <TBody>{pending!.map((p) => { const [bucket, ...rest] = (p.proof_path ?? '').split(':'); return (
              <TR key={p.id}><TD>{p.registrations?.full_name}<p className="font-mono text-xs text-muted-foreground">{p.registrations?.registration_code}</p></TD>
                <TD>{money(p.amount, p.currency)}{Number(p.amount) !== Number(p.registrations?.fee_amount) && <p className="text-xs text-red-600">Fee due {money(p.registrations?.fee_amount)}</p>}</TD>
                <TD>{p.method}<p className="font-mono text-xs">{p.reference_number}</p></TD>
                <TD>{p.proof_path ? <SignedLink bucket={bucket} path={rest.join(':')}>View</SignedLink> : '—'}</TD><TD>{formatDateTime(p.created_at)}</TD>
                <TD className="space-x-2 whitespace-nowrap"><form action={verifyPayment.bind(null, id, p.id, true)} className="inline"><Button size="sm">Verify</Button></form>
                  <form action={verifyPayment.bind(null, id, p.id, false)} className="inline"><Button size="sm" variant="outline">Reject</Button></form></TD></TR>); })}
            </TBody></Table>)}
      </CardContent></Card>

      <form className="mb-4 flex flex-wrap gap-2"><Input name="q" defaultValue={sp.q} placeholder="Search name, email, ID, institution" className="max-w-xs" />
        <Select name="status" defaultValue={sp.status ?? ''} className="max-w-[200px]"><option value="">All statuses</option>{['pending_payment', 'confirmed', 'cancelled', 'refund_requested', 'refunded'].map((x) => <option key={x}>{x}</option>)}</Select><Button variant="outline">Filter</Button></form>
      <Table><THead><tr><TH>ID</TH><TH>Name</TH><TH>Category</TH><TH>Institution / country</TH><TH>Fee</TH><TH>Status</TH><TH>Payment</TH><TH>Actions</TH></tr></THead>
        <TBody>{(regs ?? []).map((r) => (
          <TR key={r.id}><TD className="font-mono text-xs">{r.registration_code}</TD><TD>{r.full_name}<p className="text-xs text-muted-foreground">{r.email}</p></TD><TD>{r.registration_categories?.name}</TD>
            <TD>{r.institution}<p className="text-xs text-muted-foreground">{r.country}</p></TD><TD>{money(r.fee_amount, r.currency)}</TD><TD><StatusBadge status={r.status} /></TD><TD><StatusBadge status={r.payment_status} /></TD>
            <TD className="space-x-1 whitespace-nowrap">
              {r.status !== 'confirmed' && <form action={setRegistrationStatus.bind(null, id, r.id, 'confirmed', r.payment_status === 'verified' ? undefined : 'waived')} className="inline"><Button size="sm" variant="outline" title="Confirm (marks payment waived if not verified)">Confirm</Button></form>}
              {r.status === 'refund_requested' && <form action={setRegistrationStatus.bind(null, id, r.id, 'refunded', 'refunded')} className="inline"><Button size="sm" variant="outline">Mark refunded</Button></form>}
              {r.status !== 'cancelled' && <form action={setRegistrationStatus.bind(null, id, r.id, 'cancelled', undefined)} className="inline"><Button size="sm" variant="ghost">Cancel</Button></form>}
            </TD></TR>))}
        </TBody></Table>
      <div className="mt-3 flex gap-3 text-sm">{page > 1 && <a className="text-brand underline" href={`?page=${page - 1}&q=${sp.q ?? ''}&status=${sp.status ?? ''}`}>← Previous</a>}
        {(count ?? 0) > page * size && <a className="text-brand underline" href={`?page=${page + 1}&q=${sp.q ?? ''}&status=${sp.status ?? ''}`}>Next →</a>}</div>

      <Card className="mt-8"><CardHeader><CardTitle>Bulk registration import</CardTitle><CardDescription>CSV columns: email, full_name, category (exact name), institution, country, participant_type. New emails receive an account invitation.</CardDescription></CardHeader>
        <CardContent><ActionForm action={importRegistrations.bind(null, id)} submit="Import CSV"><Input type="file" name="file" accept=".csv,text/csv" required /></ActionForm></CardContent></Card>
    </>
  );
}
