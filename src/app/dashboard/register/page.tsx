import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { resolveConference } from '@/lib/resolve';
import { getDates, getSettings, windowState } from '@/lib/conference';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { ActionForm } from '@/components/action-form';
import { FileUpload } from '@/components/file-upload';
import { RazorpayButton } from '@/components/razorpay-button';
import { Button, buttonVariants } from '@/components/ui/button';
import { money, formatDateTime } from '@/lib/utils';
import { createRegistration, submitManualPayment, cancelRegistration, confirmAttendance } from '../actions';
import { ProofUploadField } from './proof-field';

export default async function Register({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { supabase, user } = await requireUser('/dashboard/register');
  const { conference: c, conferences } = await resolveConference((await searchParams).c);
  if (!c) return <PageTitle title="Registration" description="No active conference found." />;
  const [{ data: reg }, { data: profile }, { data: cats }, { data: workshops }, { data: myPapers }, dates, settings] = await Promise.all([
    supabase.from('registrations').select('*, registration_categories(name), registration_payments(*)').eq('conference_id', c.id).eq('user_id', user.id).maybeSingle(),
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('registration_categories').select('*').eq('conference_id', c.id).eq('is_active', true).order('display_order'),
    supabase.from('workshops').select('id, title, fee_amount').eq('conference_id', c.id).eq('is_active', true),
    supabase.from('papers').select('paper_code, status').eq('conference_id', c.id).eq('submitter_id', user.id).not('paper_code', 'is', null),
    getDates(c.id), getSettings(c.id),
  ]);
  const w = windowState(dates, settings);
  const gateway = process.env.PAYMENT_PROVIDER === 'razorpay' && process.env.RAZORPAY_KEY_ID;
  const switcher = conferences.length > 1 && (
    <div className="flex gap-2 text-sm">{conferences.map((x) => <Link key={x.slug} href={`?c=${x.slug}`} className={x.slug === c.slug ? 'font-semibold text-brand' : 'text-muted-foreground'}>{x.acronym}</Link>)}</div>
  );

  if (reg) {
    const payments = (reg.registration_payments ?? []) as { id: string; amount: number; method: string; reference_number: string | null; status: string; created_at: string }[];
    const awaiting = ['pending', 'failed'].includes(reg.payment_status) && !payments.some((p) => p.status === 'submitted');
    return (
      <>
        <PageTitle title={`${c.acronym} registration`} description={`Registration ID ${reg.registration_code}`} actions={<a className={buttonVariants({ variant: 'outline' })} href={`/api/registrations/${reg.id}/receipt`}>Download receipt</a>} />
        {switcher}
        <div className="grid gap-6 md:grid-cols-2">
          <Card><CardHeader><CardTitle>Status</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
            <p>Category: <b>{reg.registration_categories?.name}</b></p>
            <p>Fee: <b>{money(reg.fee_amount, reg.currency)}</b></p>
            <p>Registration: <StatusBadge status={reg.status} /></p>
            <p>Payment: <StatusBadge status={reg.payment_status} /></p>
            <p>Attendance mode: {reg.attendance_mode.replace('_', ' ')}</p>
            {reg.status === 'confirmed' && !reg.attendance_confirmed && (
              <form action={confirmAttendance}><input type="hidden" name="registration_id" value={reg.id} /><Button size="sm" variant="accent">Confirm I will attend</Button></form>)}
            {reg.attendance_confirmed && <p className="text-emerald-700">✓ Attendance confirmed</p>}
          </CardContent></Card>
          <Card><CardHeader><CardTitle>Payment</CardTitle><CardDescription>{Number(reg.fee_amount) === 0 ? 'No payment is due for this category.' : 'Pay online or submit bank transfer / UPI details for verification.'}</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {awaiting && Number(reg.fee_amount) > 0 && gateway && <RazorpayButton registrationId={reg.id} label={`Pay ${money(reg.fee_amount, reg.currency)} online`} />}
              {awaiting && Number(reg.fee_amount) > 0 && (
                <ActionForm action={submitManualPayment} submit="Submit payment details" variant="outline">
                  <input type="hidden" name="registration_id" value={reg.id} />
                  <Field label="Method"><Select name="method"><option value="bank_transfer">Bank transfer / NEFT</option><option value="upi">UPI</option><option value="dd">Demand draft</option><option value="other">Other</option></Select></Field>
                  <Field label="Transaction reference (UTR)"><Input name="reference_number" required /></Field>
                  <ProofUploadField conferenceId={c.id} registrationId={reg.id} />
                </ActionForm>
              )}
              {payments.map((p) => <p key={p.id} className="text-sm">{formatDateTime(p.created_at)} · {money(p.amount, reg.currency)} · {p.method} {p.reference_number} <StatusBadge status={p.status} /></p>)}
            </CardContent></Card>
        </div>
        {['pending_payment', 'confirmed'].includes(reg.status) && (
          <details className="mt-8 text-sm"><summary className="cursor-pointer text-muted-foreground">Cancel registration</summary>
            <form action={cancelRegistration} className="mt-3 max-w-md space-y-2"><input type="hidden" name="registration_id" value={reg.id} />
              <Textarea name="reason" placeholder="Reason" /><label className="flex gap-2"><input type="checkbox" name="refund" />Request a refund (subject to the refund policy)</label>
              <Button variant="destructive" size="sm">Cancel registration</Button></form></details>
        )}
      </>
    );
  }

  return (
    <>
      <PageTitle title={`Register for ${c.acronym}`} description={w.registrationOpen ? 'Your fee is calculated automatically from the category and date (early-bird applies automatically).' : 'Registration is currently closed.'} />
      {switcher}
      {w.registrationOpen && (
        <Card><CardContent className="pt-5">
          <ActionForm action={createRegistration} submit="Register">
            <input type="hidden" name="conference_id" value={c.id} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration category"><Select name="category_id" required>{(cats ?? []).map((k) => <option key={k.id} value={k.id}>{k.name} — {Number(k.fee_amount) ? money(k.fee_amount, k.currency) : 'Complimentary'}</option>)}</Select></Field>
              <Field label="Registering as"><Select name="participant_type">{[['author', 'Author'], ['attendee', 'Attendee'], ['student', 'Student'], ['faculty', 'Faculty'], ['industry', 'Industry'], ['invited_speaker', 'Invited speaker']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
              <Field label="Full name (as on certificate)"><Input name="full_name" defaultValue={profile?.full_name ?? ''} required /></Field>
              <Field label="Email"><Input name="email" type="email" defaultValue={user.email ?? ''} required /></Field>
              <Field label="Mobile"><Input name="mobile" defaultValue={profile?.phone ?? ''} /></Field>
              <Field label="Gender (optional)"><Input name="gender" defaultValue={profile?.gender ?? ''} /></Field>
              <Field label="Institution"><Input name="institution" defaultValue={profile?.institution ?? ''} /></Field>
              <Field label="Department"><Input name="department" defaultValue={profile?.department ?? ''} /></Field>
              <Field label="Designation"><Input name="designation" defaultValue={profile?.designation ?? ''} /></Field>
              <Field label="Country"><Input name="country" defaultValue={profile?.country ?? 'India'} /></Field>
              <Field label="State"><Input name="state" defaultValue={profile?.state ?? ''} /></Field>
              <Field label="City"><Input name="city" defaultValue={profile?.city ?? ''} /></Field>
              <Field label="Attendance mode"><Select name="attendance_mode"><option value="in_person">In person</option><option value="online">Online</option></Select></Field>
              <Field label="Paper ID(s), if author" hint={myPapers?.length ? `Your papers: ${myPapers.map((p) => p.paper_code).join(', ')}` : 'Comma-separated'}><Input name="paper_codes" /></Field>
            </div>
            {(workshops ?? []).length > 0 && <fieldset className="space-y-1"><legend className="text-sm font-medium">Workshops</legend>{workshops!.map((ws) => <label key={ws.id} className="flex gap-2 text-sm"><input type="checkbox" name="workshops" value={ws.id} />{ws.title}</label>)}</fieldset>}
            <details><summary className="cursor-pointer text-sm text-brand">GST / invoice details (optional)</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2"><Field label="GSTIN"><Input name="gst_number" /></Field><Field label="Invoice name"><Input name="invoice_name" /></Field>
                <Field label="Invoice address" className="sm:col-span-2"><Textarea name="invoice_address" /></Field></div></details>
          </ActionForm>
        </CardContent></Card>
      )}
    </>
  );
}
