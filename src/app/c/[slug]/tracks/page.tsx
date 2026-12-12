import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { Badge } from '@/components/ui/badge';
import type { Track } from '@/lib/types';

export default async function Tracks({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const { data } = await (await createClient()).from('conference_tracks').select('*').eq('conference_id', c.id).eq('is_active', true).order('display_order');
  return (
    <PageShell title="Conference Tracks" eyebrow={c.acronym} intro="Submissions are invited in the following tracks.">
      <div className="grid gap-6 md:grid-cols-2">
        {((data ?? []) as Track[]).map((t, i) => (
          <article key={t.id} className="rounded-xl border border-border p-6">
            <p className="text-xs font-semibold uppercase tracking-widest text-accent">Track {t.code ?? i + 1} · {t.submission_category}</p>
            <h2 className="mt-1 text-xl font-semibold text-brand">{t.title}</h2>
            {t.description && <p className="mt-2 text-sm text-muted-foreground">{t.description}</p>}
            {t.chair_name && <p className="mt-3 text-sm"><b>Track chair:</b> {t.chair_name}</p>}
            <div className="mt-3 flex flex-wrap gap-1.5">{t.keywords.map((k) => <Badge key={k}>{k}</Badge>)}</div>
          </article>
        ))}
      </div>
    </PageShell>
  );
}
