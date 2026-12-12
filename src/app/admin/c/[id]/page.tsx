import { requireConferenceStaff } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { StatsCharts } from '@/components/admin/stats-charts';
import { buttonVariants } from '@/components/ui/button';
import { money } from '@/lib/utils';

export default async function Overview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, conference } = await requireConferenceStaff(id);
  const { data: stats } = await supabase.rpc('conference_stats', { conf: id });
  const s = (stats ?? {}) as Record<string, number | unknown>;
  const cards: [string, unknown][] = [
    ['Total registrations', s.registrations], ['Authors', s.authors], ['Participants', s.participants], ['Papers submitted', s.papers],
    ['Awaiting reviewer', s.awaiting_assignment], ['Under review', s.under_review], ['Accepted', s.accepted], ['Rejected', s.rejected],
    ['Revision pending', s.revision_pending], ['Camera-ready pending', s.camera_ready_pending], ['Published', s.published],
    ['Payments received', money(Number(s.payments_received ?? 0))], ['Payments pending', s.payments_pending], ['Certificates', s.certificates],
    ['Active reviewers', s.reviewers_active], ['Review completion', `${s.review_completion ?? 0}%`], ['Attended', s.attendance],
    ['Acceptance rate', Number(s.papers) ? `${Math.round((100 * Number(s.accepted)) / Math.max(1, Number(s.accepted) + Number(s.rejected)))}%` : '—'],
  ];
  const exp = (kind: string, fmt: string) => `/api/export/${kind}?conference=${id}&format=${fmt}`;
  return (
    <>
      <PageTitle title={`${conference.acronym} dashboard`} description={conference.title} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {cards.map(([k, v]) => <div key={k} className="rounded-lg border border-border p-4"><p className="text-xs text-muted-foreground">{k}</p><p className="mt-1 font-serif text-2xl font-bold text-brand">{String(v ?? 0)}</p></div>)}
      </div>
      <div className="mt-8"><StatsCharts stats={s} /></div>
      <h2 className="mb-3 mt-10 text-lg font-semibold text-brand">Reports & exports</h2>
      <div className="flex flex-wrap gap-2">
        {[['registrations', 'Registrations'], ['papers', 'Papers'], ['accepted', 'Accepted papers'], ['reviews', 'Reviews'], ['attendance', 'Attendance'], ['payments', 'Payments'], ['certificates', 'Certificates'], ['publication', 'Publication metadata']].map(([k, l]) => (
          <span key={k} className="inline-flex overflow-hidden rounded-md border border-border text-sm"><span className="bg-muted px-3 py-1.5">{l}</span>
            <a className="px-2 py-1.5 hover:bg-muted" href={exp(k, 'csv')}>CSV</a><a className="border-l border-border px-2 py-1.5 hover:bg-muted" href={exp(k, 'xlsx')}>Excel</a></span>
        ))}
        <a className={buttonVariants({ variant: 'outline', size: 'sm' })} href={`/api/export/summary?conference=${id}&format=pdf`}>Summary report (PDF)</a>
      </div>
    </>
  );
}
