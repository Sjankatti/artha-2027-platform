import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';

export default async function Faqs({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const { data } = await (await createClient()).from('conference_pages').select('title, body_md').eq('conference_id', c.id).like('page_key', 'faq%').order('display_order');
  const items = (data ?? []).flatMap((p) => p.body_md.split(/\n(?=Q:)/).map((b: string) => b.trim()).filter(Boolean));
  const qa = items.map((s) => { const m = s.match(/^Q:\s*([\s\S]*?)\s*A:\s*([\s\S]*)$/); return m ? { q: m[1], a: m[2] } : { q: s, a: '' }; });
  return (
    <PageShell title="Frequently Asked Questions" eyebrow={c.acronym} intro="Can't find an answer? Use the assistant at the bottom-right or contact the secretariat.">
      <div className="max-w-3xl space-y-3">
        {qa.length === 0 && <p className="text-muted-foreground">FAQs will be published soon.</p>}
        {qa.map((x, i) => (
          <details key={i} className="rounded-lg border border-border p-4 [&_summary]:cursor-pointer">
            <summary className="font-medium">{x.q}</summary><p className="mt-2 text-sm text-muted-foreground">{x.a}</p>
          </details>
        ))}
      </div>
    </PageShell>
  );
}
