import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { formatDateTime } from '@/lib/utils';

export default async function Audit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ table?: string }> }) {
  const { id } = await params; const { table } = await searchParams;
  const { supabase } = await requireConferenceStaff(id, true);
  let q = supabase.from('audit_logs').select('*').eq('conference_id', id).order('created_at', { ascending: false }).limit(200);
  if (table) q = q.eq('table_name', table);
  const [{ data: logs }, { data: activity }] = await Promise.all([q,
    supabase.from('admin_activity_logs').select('*, profiles(full_name)').eq('conference_id', id).order('created_at', { ascending: false }).limit(100)]);
  const actors = new Map((activity ?? []).map((a) => [a.actor_id, (a.profiles as { full_name: string } | null)?.full_name]));
  return (
    <>
      <PageTitle title="Audit log" description="Immutable record of data changes (database triggers) and administrative actions." />
      <h2 className="mb-2 font-semibold">Admin actions</h2>
      <Table><THead><tr><TH>When</TH><TH>Who</TH><TH>Action</TH><TH>Target</TH><TH>Details</TH></tr></THead>
        <TBody>{(activity ?? []).map((a) => <TR key={a.id}><TD className="whitespace-nowrap">{formatDateTime(a.created_at)}</TD><TD>{(a.profiles as { full_name: string } | null)?.full_name}</TD><TD>{a.action}</TD><TD className="text-xs">{a.target_type} {a.target_id?.slice(0, 8)}</TD><TD className="max-w-md truncate font-mono text-xs">{a.details ? JSON.stringify(a.details) : ''}</TD></TR>)}</TBody></Table>
      <h2 className="mb-2 mt-8 font-semibold">Data changes {table && `· ${table}`}</h2>
      <form className="mb-2 text-sm"><select name="table" defaultValue={table ?? ''} className="rounded border border-border bg-background px-2 py-1"><option value="">All tables</option>{['papers', 'paper_decisions', 'paper_reviewer_assignments', 'registrations', 'registration_payments', 'certificates', 'published_papers', 'conference_dates', 'user_roles', 'camera_ready_submissions', 'conferences'].map((t) => <option key={t}>{t}</option>)}</select> <button className="text-brand underline">Filter</button></form>
      <Table><THead><tr><TH>When</TH><TH>Actor</TH><TH>Table</TH><TH>Action</TH><TH>Change</TH></tr></THead>
        <TBody>{(logs ?? []).map((l) => {
          const changed = l.action === 'UPDATE' && l.old_data && l.new_data ? Object.keys(l.new_data).filter((k) => JSON.stringify(l.new_data[k]) !== JSON.stringify(l.old_data[k]) && k !== 'updated_at') : [];
          return <TR key={l.id}><TD className="whitespace-nowrap">{formatDateTime(l.created_at)}</TD><TD className="text-xs">{actors.get(l.actor_id) ?? l.actor_id?.slice(0, 8) ?? 'system'}</TD><TD>{l.table_name}</TD><TD>{l.action}</TD>
            <TD className="max-w-md font-mono text-xs">{changed.map((k) => `${k}: ${JSON.stringify(l.old_data[k])} → ${JSON.stringify(l.new_data[k])}`).join('; ').slice(0, 300)}</TD></TR>;
        })}</TBody></Table>
    </>
  );
}
