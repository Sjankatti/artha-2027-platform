import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { StatusBadge } from '@/components/ui/badge';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { CrudManager } from '@/components/admin/crud-manager';
import { formatDateTime } from '@/lib/utils';
import { sendBulkEmail, runQueueNow } from '../../../actions';

export default async function Emails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceStaff(id, true);
  const [{ data: templates }, { data: queue }, { count: queued }, { count: failed }] = await Promise.all([
    supabase.from('email_templates').select('*').eq('conference_id', id).order('template_key'),
    supabase.from('notification_queue').select('id, to_email, subject, status, attempts, last_error, created_at').eq('conference_id', id).order('created_at', { ascending: false }).limit(100),
    supabase.from('notification_queue').select('id', { count: 'exact', head: true }).eq('conference_id', id).eq('status', 'queued'),
    supabase.from('notification_queue').select('id', { count: 'exact', head: true }).eq('conference_id', id).eq('status', 'failed'),
  ]);
  return (
    <>
      <PageTitle title="Email & notifications" description={`Provider: ${process.env.EMAIL_PROVIDER ?? 'console'} · ${queued ?? 0} queued · ${failed ?? 0} failed`}
        actions={<form action={runQueueNow.bind(null, id)}><Button variant="outline" size="sm">Process queue now</Button></form>} />
      <Card className="mb-8"><CardHeader><CardTitle>Send to a group</CardTitle><CardDescription>Placeholders such as {'{{participant_name}}'}, {'{{paper_id}}'}, {'{{paper_title}}'}, {'{{registration_id}}'}, {'{{conference_name}}'} are filled per recipient.</CardDescription></CardHeader><CardContent>
        <ActionForm action={sendBulkEmail.bind(null, id)} submit="Queue emails">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Recipients"><Select name="group">
              <option value="all_registered">All registered participants</option><option value="confirmed">Confirmed registrations</option><option value="pending_payment">Pending payment</option>
              <option value="authors_all">Corresponding authors — all submissions</option><option value="authors_accepted">Corresponding authors — accepted</option><option value="authors_camera_ready">Camera-ready pending</option>
              <option value="reviewers">Reviewers</option><option value="custom">Custom list</option></Select></Field>
            <Field label="Custom emails (if Custom list)"><Input name="emails" placeholder="a@x.edu, b@y.org" /></Field>
          </div>
          <Field label="Subject"><Input name="subject" required /></Field>
          <Field label="Body (HTML allowed)"><Textarea name="body_html" rows={8} required defaultValue={'<p>Dear {{participant_name}},</p>\n<p></p>\n<p>Regards,<br/>{{conference_name}} Secretariat</p>'} /></Field>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="preview" defaultChecked />Preview recipients only (uncheck to send)</label>
        </ActionForm></CardContent></Card>
      <h2 className="mb-3 text-xl font-semibold text-brand">Templates (automated workflow emails)</h2>
      <CrudManager entity="emails" conferenceId={id} rows={templates ?? []} />
      <h2 className="mb-3 mt-10 text-xl font-semibold text-brand">Delivery log</h2>
      <Table><THead><tr><TH>To</TH><TH>Subject</TH><TH>Status</TH><TH>Attempts</TH><TH>Created</TH><TH>Error</TH></tr></THead>
        <TBody>{(queue ?? []).map((q) => <TR key={q.id}><TD>{q.to_email}</TD><TD>{q.subject}</TD><TD><StatusBadge status={q.status} /></TD><TD>{q.attempts}</TD><TD>{formatDateTime(q.created_at)}</TD><TD className="max-w-xs truncate text-xs text-red-600">{q.last_error}</TD></TR>)}</TBody></Table>
    </>
  );
}
