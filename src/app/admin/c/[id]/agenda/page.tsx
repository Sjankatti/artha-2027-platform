import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ActionForm } from '@/components/action-form';
import { CrudManager } from '@/components/admin/crud-manager';
import { formatDateTime } from '@/lib/utils';
import { addPaperToSession, markPresented, linkSpeakerToSession } from '../../../actions';

export default async function Agenda({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireConferenceStaff(id, true);
  const [{ data: sessions }, { data: rooms }, { data: speakers }] = await Promise.all([
    supabase.from('conference_sessions').select('*, session_papers(paper_id, slot_order, presenter_name, presented, papers(paper_code, title))').eq('conference_id', id).order('starts_at'),
    supabase.from('conference_rooms').select('*').eq('conference_id', id).order('name'),
    supabase.from('speakers').select('id, name').eq('conference_id', id).order('name'),
  ]);
  const roomOpts = (rooms ?? []).map((r) => ({ value: r.id, label: r.name }));
  const sessionOpts = (sessions ?? []).map((s) => <option key={s.id} value={s.id}>{formatDateTime(s.starts_at)} — {s.title}</option>);
  return (
    <>
      <PageTitle title="Agenda & sessions" description="Build the programme; the public agenda, PDF and calendar file update automatically." actions={<><a className="text-sm text-brand underline" href={`/api/agenda/pdf?conference=${id}`}>PDF</a><a className="text-sm text-brand underline" href={`/api/export/agenda?conference=${id}&format=xlsx`}>Excel</a><a className="text-sm text-brand underline" href={`/api/agenda/ics?conference=${id}`}>ICS</a></>} />
      <h2 className="mb-3 text-lg font-semibold text-brand">Rooms</h2>
      <CrudManager entity="rooms" conferenceId={id} rows={rooms ?? []} />
      <h2 className="mb-3 mt-10 text-lg font-semibold text-brand">Sessions</h2>
      <CrudManager entity="sessions" conferenceId={id} rows={(sessions ?? []).map(({ session_papers: _sp, ...s }) => s)} options={{ room_id: roomOpts }} defaults={{ session_type: 'paper', is_public: true, presentation_minutes: 15 }} />
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <Card><CardHeader><CardTitle>Schedule a paper</CardTitle></CardHeader><CardContent>
          <ActionForm action={addPaperToSession.bind(null, id)} submit="Add to session">
            <Field label="Session"><Select name="session_id" required>{sessionOpts}</Select></Field>
            <div className="grid grid-cols-3 gap-2"><Field label="Paper ID"><Input name="paper_code" placeholder="ARTHA2027-001" required /></Field><Field label="Slot #"><Input type="number" name="slot_order" defaultValue={1} /></Field><Field label="Presenter"><Input name="presenter_name" /></Field></div>
          </ActionForm></CardContent></Card>
        <Card><CardHeader><CardTitle>Link a speaker</CardTitle></CardHeader><CardContent>
          <ActionForm action={linkSpeakerToSession.bind(null, id)} submit="Link speaker">
            <Field label="Session"><Select name="session_id" required>{sessionOpts}</Select></Field>
            <Field label="Speaker"><Select name="speaker_id" required>{(speakers ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
          </ActionForm></CardContent></Card>
      </div>
      <h2 className="mb-3 mt-10 text-lg font-semibold text-brand">Paper sessions — mark presentations</h2>
      <div className="space-y-4">{(sessions ?? []).filter((s) => s.session_papers?.length).map((s) => (
        <Card key={s.id}><CardHeader><CardTitle className="text-base">{s.title} · {formatDateTime(s.starts_at)}</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
          {[...s.session_papers].sort((a: { slot_order: number }, b: { slot_order: number }) => a.slot_order - b.slot_order).map((sp: { paper_id: string; slot_order: number; presenter_name: string | null; presented: boolean; papers: { paper_code: string; title: string } }) => (
            <div key={sp.paper_id} className="flex items-center justify-between gap-2"><span>{sp.slot_order}. <span className="font-mono text-xs">{sp.papers?.paper_code}</span> {sp.papers?.title} {sp.presenter_name && `— ${sp.presenter_name}`}</span>
              <form action={markPresented.bind(null, id, s.id, sp.paper_id, !sp.presented)}><Button size="sm" variant={sp.presented ? 'default' : 'outline'}>{sp.presented ? '✓ Presented' : 'Mark presented'}</Button></form></div>))}
        </CardContent></Card>))}</div>
    </>
  );
}
