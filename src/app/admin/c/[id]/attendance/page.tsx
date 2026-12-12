import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { formatDateTime } from '@/lib/utils';
import { markAttendance, importAttendance, correctAttendance } from '../../../actions';

export default async function Attendance({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceStaff(id, true);
  const [{ data: sessions }, { data: records }, { count: confirmed }] = await Promise.all([
    supabase.from('conference_sessions').select('id, title, starts_at').eq('conference_id', id).order('starts_at'),
    supabase.from('attendance_records').select('*, registrations(registration_code, full_name, attendance_mode), conference_sessions(title)').eq('conference_id', id).order('marked_at', { ascending: false }).limit(300),
    supabase.from('registrations').select('id', { count: 'exact', head: true }).eq('conference_id', id).eq('status', 'confirmed'),
  ]);
  const present = new Set((records ?? []).filter((r) => r.is_present).map((r) => r.registration_id)).size;
  return (
    <>
      <PageTitle title="Attendance" description={`${present} of ${confirmed ?? 0} confirmed participants marked present.`} actions={<a className="text-sm text-brand underline" href={`/api/export/attendance?conference=${id}&format=xlsx`}>Attendance report</a>} />
      <div className="grid gap-6 md:grid-cols-2">
        <Card><CardHeader><CardTitle>Check-in desk</CardTitle><CardDescription>Type or scan the registration ID (the QR on the registration receipt encodes it). A USB barcode/QR scanner works as a keyboard here.</CardDescription></CardHeader><CardContent>
          <ActionForm action={markAttendance.bind(null, id)} submit="Mark present">
            <Field label="Registration ID"><Input name="code" autoFocus autoComplete="off" placeholder="ARTHA2027-REG-0001" required /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label="Session (blank = whole conference)"><Select name="session_id"><option value="">Conference day check-in</option>{(sessions ?? []).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</Select></Field>
              <Field label="Method"><Select name="method"><option value="qr">QR scan</option><option value="registration_id">Registration ID</option><option value="online">Online verification</option><option value="admin">Admin</option></Select></Field></div>
          </ActionForm></CardContent></Card>
        <Card><CardHeader><CardTitle>Bulk import</CardTitle><CardDescription>CSV with a registration_code column (e.g. an online-platform attendance export).</CardDescription></CardHeader><CardContent>
          <ActionForm action={importAttendance.bind(null, id)} submit="Import"><Input type="file" name="file" accept=".csv" required /></ActionForm></CardContent></Card>
      </div>
      <Table className="mt-8"><THead><tr><TH>Registration</TH><TH>Name</TH><TH>Session</TH><TH>Method</TH><TH>Marked</TH><TH>Present</TH><TH /></tr></THead>
        <TBody>{(records ?? []).map((r) => (
          <TR key={r.id}><TD className="font-mono text-xs">{r.registrations?.registration_code}</TD><TD>{r.registrations?.full_name}</TD><TD>{r.conference_sessions?.title ?? 'Conference'}</TD><TD>{r.method}</TD><TD>{formatDateTime(r.marked_at)}</TD><TD>{r.is_present ? '✓' : '✗'}{r.correction_note && <span className="text-xs text-muted-foreground"> (corrected)</span>}</TD>
            <TD><form action={correctAttendance.bind(null, id, r.id, !r.is_present)}><Button size="sm" variant="ghost">{r.is_present ? 'Mark absent' : 'Mark present'}</Button></form></TD></TR>))}
        </TBody></Table>
    </>
  );
}
