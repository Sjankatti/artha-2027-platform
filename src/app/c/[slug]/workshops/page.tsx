import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { formatDateTime, money } from '@/lib/utils';

export default async function Workshops({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const { data } = await (await createClient()).from('workshops').select('*').eq('conference_id', c.id).eq('is_active', true).order('starts_at');
  return (
    <PageShell title="Workshops" eyebrow={c.acronym}>
      {(data ?? []).length === 0 ? <p className="text-muted-foreground">Workshops will be announced soon.</p> : (
        <div className="grid gap-6 md:grid-cols-2">{data!.map((w) => (
          <article key={w.id} className="rounded-xl border border-border p-6">
            <h2 className="text-xl font-semibold text-brand">{w.title}</h2>
            <p className="text-sm text-accent">{formatDateTime(w.starts_at)}{w.capacity ? ` · ${w.capacity} seats` : ''} · {Number(w.fee_amount) ? money(w.fee_amount) : 'Free for registered participants'}</p>
            <p className="mt-3 text-sm">{w.description}</p>
          </article>))}
        </div>
      )}
    </PageShell>
  );
}
