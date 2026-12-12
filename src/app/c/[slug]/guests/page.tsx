/* eslint-disable @next/next/no-img-element */
import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { formatDateTime } from '@/lib/utils';
import type { Guest } from '@/lib/types';

export default async function Guests({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const { data } = await (await createClient()).from('conference_guests').select('*').eq('conference_id', c.id).order('display_order');
  return (
    <PageShell title="Chief Guests & Dignitaries" eyebrow={c.acronym}>
      <div className="grid gap-6 md:grid-cols-2">
        {((data ?? []) as Guest[]).map((g) => (
          <article key={g.id} className="flex gap-5 rounded-xl border border-border p-6">
            <div className="h-28 w-28 shrink-0 overflow-hidden rounded-full border-4 border-[var(--accent)] bg-muted">
              {g.photo_url ? <img src={g.photo_url} alt={g.name} className="h-full w-full object-cover" /> : null}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-accent">{g.guest_role}</p>
              <h2 className="text-lg font-semibold">{g.name}</h2>
              <p className="text-sm text-muted-foreground">{[g.designation, g.institution].filter(Boolean).join(', ')}</p>
              {g.event_role && <p className="mt-1 text-sm">{g.event_role}{g.event_date ? ` · ${formatDateTime(g.event_date)}` : ''}</p>}
              {g.biography && <p className="mt-2 text-sm text-muted-foreground">{g.biography}</p>}
            </div>
          </article>
        ))}
      </div>
    </PageShell>
  );
}
