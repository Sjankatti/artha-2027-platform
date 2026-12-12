import { getConference, getDates } from '@/lib/conference';
import { PageShell } from '@/components/site/page-shell';
import { formatDate } from '@/lib/utils';

export default async function Dates({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const dates = await getDates(c.id);
  const now = Date.now();
  return (
    <PageShell title="Important Dates" eyebrow={c.acronym} intro="All dates are in Indian Standard Time (IST) unless stated otherwise.">
      <ol className="relative max-w-3xl border-l-2 border-[var(--accent)] pl-8">
        {dates.map((d) => {
          const past = +new Date(d.date_value) < now;
          return (
            <li key={d.id} className="mb-8">
              <span className={`absolute -left-[9px] mt-1.5 h-4 w-4 rounded-full border-2 border-[var(--accent)] ${past ? 'bg-[var(--accent)]' : 'bg-background'}`} />
              <p className={`font-serif text-lg font-semibold ${past ? 'text-muted-foreground line-through' : 'text-brand'}`}>{d.label}</p>
              <p className="text-sm">{d.is_extended && <span className="mr-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">Extended</span>}{formatDate(d.date_value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </li>
          );
        })}
      </ol>
    </PageShell>
  );
}
