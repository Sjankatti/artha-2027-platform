import { getConference } from '@/lib/conference';
import { createAdminClient } from '@/lib/supabase/admin';
import { PageShell } from '@/components/site/page-shell';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';

export const revalidate = 300;

/** Public accepted-papers list. Only shown when the admin enables "publish accepted list" (settings.extra.publish_accepted_list). Exposes code, title, track only. */
export default async function Accepted({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  let rows: { paper_code: string; title: string; track: string }[] = [];
  let enabled = false;
  try {
    const db = createAdminClient();
    const { data: s } = await db.from('conference_settings').select('extra').eq('conference_id', c.id).single();
    enabled = Boolean((s?.extra as Record<string, unknown>)?.publish_accepted_list);
    if (enabled) {
      const { data } = await db.from('papers').select('paper_code, title, conference_tracks(title)').eq('conference_id', c.id)
        .in('status', ['accepted', 'conditionally_accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready', 'published']).order('paper_code');
      rows = (data ?? []).map((p) => ({ paper_code: p.paper_code!, title: p.title, track: (p.conference_tracks as unknown as { title: string } | null)?.title ?? '' }));
    }
  } catch { /* service key missing */ }
  return (
    <PageShell title="Accepted Papers" eyebrow={c.acronym}>
      {!enabled ? <p className="text-muted-foreground">The list of accepted papers will be published after notifications are sent.</p> : (
        <Table><THead><tr><TH>Paper ID</TH><TH>Title</TH><TH>Track</TH></tr></THead>
          <TBody>{rows.map((r) => <TR key={r.paper_code}><TD className="font-mono text-xs">{r.paper_code}</TD><TD>{r.title}</TD><TD>{r.track}</TD></TR>)}</TBody></Table>
      )}
    </PageShell>
  );
}
