import { notFound } from 'next/navigation';
import { requireConferenceStaff } from '@/lib/auth';
import { ENTITIES } from '@/lib/crud-config';
import { PageTitle } from '@/components/app-shell';
import { CrudManager } from '@/components/admin/crud-manager';

const HELP: Record<string, string> = {
  pages: 'All public pages are rendered from this content. AI-generated drafts must be reviewed and set to Published to appear.',
  dates: 'Dates drive the countdown, submission/registration windows, early-bird fees and reminders automatically.',
  categories: 'Fees are applied automatically at registration; early-bird applies until the early_bird_deadline date.',
  committees: 'Create committees here, then add members below.',
  knowledge: 'Approved documents are used by the RAG chatbot. Website pages are added automatically on re-index.',
};

export default async function Manage({ params }: { params: Promise<{ id: string; entity: string }> }) {
  const { id, entity } = await params;
  const def = ENTITIES[entity]; if (!def) notFound();
  const { supabase } = await requireConferenceStaff(id, true);
  const { data: rows } = await supabase.from(def.table).select('*').eq('conference_id', id).order(def.order, { ascending: true, nullsFirst: false });
  const options: Record<string, { value: string; label: string }[]> = {};
  let members = null;
  if (entity === 'committees') {
    options.committee_id = (rows ?? []).map((c) => ({ value: c.id, label: c.name }));
    members = (await supabase.from('committee_members').select('*').eq('conference_id', id).order('display_order')).data ?? [];
  }
  if (entity === 'sessions') options.room_id = ((await supabase.from('conference_rooms').select('id, name').eq('conference_id', id)).data ?? []).map((r) => ({ value: r.id, label: r.name }));
  return (
    <>
      <PageTitle title={def.title} description={HELP[entity]} />
      <CrudManager entity={entity} conferenceId={id} rows={rows ?? []} options={options} />
      {members && (<><h2 className="mb-3 mt-10 text-xl font-semibold text-brand">Committee members</h2>
        <CrudManager entity="members" conferenceId={id} rows={members} options={options} /></>)}
    </>
  );
}
