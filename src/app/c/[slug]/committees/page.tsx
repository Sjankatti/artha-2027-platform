import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';

export default async function Committees({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const supabase = await createClient();
  const { data: committees } = await supabase.from('conference_committees').select('id, name, description, committee_members(*)').eq('conference_id', c.id).order('display_order');
  return (
    <PageShell title="Committees" eyebrow={c.acronym}>
      <div className="space-y-10">
        {(committees ?? []).map((cm) => {
          const members = ((cm.committee_members ?? []) as { id: string; name: string; role_title: string | null; designation: string | null; institution: string | null; country: string | null; display_order: number }[]).sort((a, b) => a.display_order - b.display_order);
          return (
            <section key={cm.id}>
              <h2 className="border-b-2 border-[var(--accent)] pb-2 text-2xl font-bold text-brand">{cm.name}</h2>
              {members.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Members will be announced soon.</p> : (
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {members.map((m) => (
                    <li key={m.id} className="rounded-lg border border-border p-4">
                      <p className="font-semibold">{m.name}</p>
                      {m.role_title && <p className="text-xs font-semibold uppercase tracking-wider text-accent">{m.role_title}</p>}
                      <p className="text-sm text-muted-foreground">{[m.designation, m.institution, m.country].filter(Boolean).join(', ')}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </PageShell>
  );
}
