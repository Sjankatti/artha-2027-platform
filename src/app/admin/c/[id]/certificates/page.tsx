import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { CrudManager } from '@/components/admin/crud-manager';
import { GeneratePanel } from './generate-panel';
import { TemplateBackground } from './template-background';
import { CERT_TYPES } from '@/lib/types';
import { formatDate, humanize } from '@/lib/utils';
import { saveCertificateTemplate, saveEligibilityRule, revokeCertificate } from '../../../actions';

export default async function Certificates({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params; const { t } = await searchParams;
  const { supabase } = await requireConferenceStaff(id, true);
  const [{ data: templates }, { data: rules }, { data: signatories }, { data: certs }] = await Promise.all([
    supabase.from('certificate_templates').select('*').eq('conference_id', id).order('created_at'),
    supabase.from('certificate_eligibility_rules').select('*').eq('conference_id', id),
    supabase.from('certificate_signatories').select('*').eq('conference_id', id).order('display_order'),
    supabase.from('certificates').select('id, serial_number, recipient_name, cert_type, status, issued_at, emailed_at, papers(paper_code)').eq('conference_id', id).order('issued_at', { ascending: false }).limit(200),
  ]);
  const tpl = templates?.find((x) => x.id === t) ?? templates?.[0];
  return (
    <>
      <PageTitle title="Certificates" description="Design templates, set eligibility rules, generate in bulk, email, revoke and reissue. Every certificate has a unique number and QR verification." />
      <GeneratePanel conferenceId={id} templates={(templates ?? []).map((x) => ({ id: x.id, name: x.name, cert_type: x.cert_type }))} />

      <Card className="my-8"><CardHeader><CardTitle>Template editor</CardTitle><CardDescription>
        Layout is a JSON list of elements positioned in page fractions (x, y from 0 to 1). Kinds: text, logo, image, qr, signatures. Dynamic fields: {'{{participant_name}} {{registration_id}} {{paper_id}} {{paper_title}} {{author_names}} {{conference_title}} {{conference_acronym}} {{conference_dates}} {{certificate_category}} {{institution}} {{attendance_status}} {{certificate_serial}} {{issue_date}} {{body_line}} {{verify_url}}'}
      </CardDescription></CardHeader><CardContent>
        <div className="mb-3 flex flex-wrap gap-2 text-sm">{(templates ?? []).map((x) => <a key={x.id} href={`?t=${x.id}`} className={`rounded-full border px-3 py-1 ${x.id === tpl?.id ? 'border-[var(--brand)] text-brand' : 'border-border'}`}>{x.name}</a>)}<a href="?t=new" className="rounded-full border border-dashed border-border px-3 py-1">+ New template</a></div>
        <ActionForm action={saveCertificateTemplate.bind(null, id)} submit="Save template">
          {tpl && t !== 'new' && <input type="hidden" name="id" value={tpl.id} />}
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Name"><Input name="name" defaultValue={t === 'new' ? '' : tpl?.name} required /></Field>
            <Field label="Certificate type"><Select name="cert_type" defaultValue={t === 'new' ? 'participation' : tpl?.cert_type}>{CERT_TYPES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select></Field>
            <Field label="Size"><Select name="page_size" defaultValue={tpl?.page_size ?? 'A4'}><option>A4</option><option>Letter</option></Select></Field>
            <Field label="Orientation"><Select name="orientation" defaultValue={tpl?.orientation ?? 'landscape'}><option>landscape</option><option>portrait</option></Select></Field>
          </div>
          <TemplateBackground conferenceId={id} initial={t === 'new' ? null : tpl?.background_path} />
          <fieldset><legend className="mb-1 text-sm font-medium">Signatories</legend><div className="flex flex-wrap gap-4">{(signatories ?? []).map((s) => <label key={s.id} className="flex gap-2 text-sm"><input type="checkbox" name="signatory_ids" value={s.id} defaultChecked={tpl?.signatory_ids?.includes(s.id)} />{s.name}, {s.designation}</label>)}</div></fieldset>
          <Field label="Layout (JSON)"><Textarea name="layout" className="font-mono text-xs" rows={16} defaultValue={JSON.stringify(t === 'new' ? (templates?.[0]?.layout ?? []) : tpl?.layout ?? [], null, 1)} /></Field>
        </ActionForm>
        {tpl && t !== 'new' && <a className="mt-3 inline-block text-sm text-brand underline" target="_blank" href={`/api/certificates/preview?template=${tpl.id}`}>Preview with sample data (PDF) ↗</a>}
      </CardContent></Card>

      <Card className="mb-8"><CardHeader><CardTitle>Eligibility rules</CardTitle><CardDescription>Certificates are generated only for recipients who meet the rule for that type.</CardDescription></CardHeader><CardContent className="space-y-4">
        {CERT_TYPES.map((ct) => { const r = rules?.find((x) => x.cert_type === ct); return (
          <ActionForm key={ct} action={saveEligibilityRule.bind(null, id)} submit="Save" variant="outline" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border pb-3 text-sm">
            <input type="hidden" name="cert_type" value={ct} /><b className="w-44">{humanize(ct)}</b>
            {[['require_registration_confirmed', 'Registration confirmed'], ['require_payment_verified', 'Payment verified'], ['require_attendance', 'Attendance'], ['require_paper_accepted', 'Paper accepted'], ['require_presentation_done', 'Presented'], ['require_review_completed', 'Review completed']].map(([k, l]) => (
              <label key={k} className="flex gap-1"><input type="checkbox" name={k} defaultChecked={r ? Boolean(r[k]) : ['require_registration_confirmed', 'require_payment_verified', 'require_attendance'].includes(k)} />{l}</label>))}
          </ActionForm>); })}
      </CardContent></Card>

      <h2 className="mb-3 text-xl font-semibold text-brand">Signatories</h2>
      <CrudManager entity="signatories" conferenceId={id} rows={signatories ?? []} />

      <h2 className="mb-3 mt-10 text-xl font-semibold text-brand">Issued certificates</h2>
      <Table><THead><tr><TH>Number</TH><TH>Recipient</TH><TH>Type</TH><TH>Issued</TH><TH>Status</TH><TH /></tr></THead>
        <TBody>{(certs ?? []).map((c) => (
          <TR key={c.id}><TD className="font-mono text-xs">{c.serial_number}</TD><TD>{c.recipient_name}</TD><TD>{humanize(c.cert_type)} {(c.papers as unknown as { paper_code: string } | null)?.paper_code}</TD><TD>{formatDate(c.issued_at)}{c.emailed_at ? ' · emailed' : ''}</TD><TD><StatusBadge status={c.status} /></TD>
            <TD className="space-x-2 whitespace-nowrap"><a className="text-sm text-brand underline" href={`/api/certificates/${c.id}/download`}>PDF</a>
              {c.status !== 'revoked' && <form action={revokeCertificate.bind(null, id, c.id, 'Revoked by admin')} className="inline"><Button size="sm" variant="ghost">Revoke</Button></form>}
              {c.status !== 'revoked' && <form action={`/api/certificates/${c.id}/reissue`} method="post" className="inline"><Button size="sm" variant="ghost">Reissue</Button></form>}</TD></TR>))}
        </TBody></Table>
    </>
  );
}
