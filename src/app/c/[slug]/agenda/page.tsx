import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { formatDate, humanize } from '@/lib/utils';

export default async function Agenda({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const supabase = await createClient();
  const { data: sessions } = await supabase.from('conference_sessions')
    .select('*, conference_rooms(name), session_speakers(speakers(name)), session_papers(slot_order, presenter_name, papers(paper_code, title))')
    .eq('conference_id', c.id).order('starts_at');
  const byDay = new Map<string, typeof sessions>();
  for (const s of sessions ?? []) {
    const k = new Date(s.starts_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    byDay.set(k, [...(byDay.get(k) ?? []), s]);
  }
  const t = (d: string) => new Date(d).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  return (
    <PageShell title="Conference Agenda" eyebrow={c.acronym}>
      <div className="mb-6 flex gap-3">
        <a href={`/api/agenda/ics?conference=${c.id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>Add to calendar (.ics)</a>
        <a href={`/api/agenda/pdf?conference=${c.id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>Download PDF</a>
      </div>
      {byDay.size === 0 && <p className="text-muted-foreground">The detailed programme will be published soon.</p>}
      {[...byDay.entries()].map(([day, list], i) => (
        <section key={day} className="mb-12">
          <h2 className="mb-4 text-2xl font-bold text-brand">Day {i + 1} · {formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          <div className="divide-y divide-border rounded-xl border border-border">
            {list!.map((s) => (
              <div key={s.id} className="grid gap-3 p-4 md:grid-cols-[140px_1fr]">
                <p className="font-mono text-sm text-muted-foreground">{t(s.starts_at)} – {t(s.ends_at)}</p>
                <div>
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={s.session_type === 'break' ? 'gray' : s.session_type === 'keynote' ? 'amber' : 'blue'}>{humanize(s.session_type)}</Badge>
                    <h3 className="font-semibold">{s.title}</h3></div>
                  <p className="text-sm text-muted-foreground">{[s.conference_rooms?.name, s.chair_name && `Chair: ${s.chair_name}`].filter(Boolean).join(' · ')}</p>
                  {(s.session_speakers ?? []).length > 0 && <p className="text-sm">Speakers: {s.session_speakers.map((x: { speakers: { name: string } | null }) => x.speakers?.name).join(', ')}</p>}
                  {(s.session_papers ?? []).length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {[...s.session_papers].sort((a: { slot_order: number }, b: { slot_order: number }) => a.slot_order - b.slot_order).map((p: { papers: { paper_code: string; title: string } | null; presenter_name: string | null }, j: number) => (
                        <li key={j}><span className="font-mono text-xs text-accent">{p.papers?.paper_code}</span> {p.papers?.title}{p.presenter_name ? ` — ${p.presenter_name}` : ''}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </PageShell>
  );
}
