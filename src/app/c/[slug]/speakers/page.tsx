/* eslint-disable @next/next/no-img-element */
import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { formatDateTime } from '@/lib/utils';
import type { Speaker } from '@/lib/types';

const ORDER = ['Keynote Speaker', 'Invited Speaker', 'Guest Speaker', 'Industry Speaker', 'Panelist'];

export default async function Speakers({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const { data } = await (await createClient()).from('speakers').select('*').eq('conference_id', c.id).order('display_order');
  const speakers = (data ?? []) as Speaker[];
  return (
    <PageShell title="Speakers" eyebrow={c.acronym}>
      {ORDER.filter((cat) => speakers.some((s) => s.category === cat)).map((cat) => (
        <section key={cat} className="mb-14">
          <h2 className="mb-6 text-2xl font-bold text-brand">{cat}s</h2>
          <div className="space-y-6">
            {speakers.filter((s) => s.category === cat).map((s) => (
              <article key={s.id} className="grid gap-6 rounded-xl border border-border p-6 md:grid-cols-[160px_1fr]">
                <div className="h-40 w-40 overflow-hidden rounded-lg bg-muted">
                  {s.photo_url ? <img src={s.photo_url} alt={s.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center font-serif text-4xl text-brand">{s.name[0]}</div>}
                </div>
                <div>
                  <h3 className="text-xl font-semibold">{s.name}</h3>
                  <p className="text-sm text-muted-foreground">{[s.designation, s.institution, s.country].filter(Boolean).join(', ')}</p>
                  {s.talk_title && <p className="mt-3 font-serif text-lg text-brand">“{s.talk_title}”</p>}
                  {s.speaking_at && <p className="text-sm text-accent">{formatDateTime(s.speaking_at)}</p>}
                  {s.talk_abstract && <p className="mt-2 text-sm">{s.talk_abstract}</p>}
                  {s.biography && <p className="mt-3 text-sm text-muted-foreground">{s.biography}</p>}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </PageShell>
  );
}
