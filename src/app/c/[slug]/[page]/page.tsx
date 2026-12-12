import { notFound } from 'next/navigation';
import { getConference, getPage } from '@/lib/conference';
import { PageShell } from '@/components/site/page-shell';
import { Markdown } from '@/components/site/markdown';

const MAP: Record<string, string> = {
  about: 'about', theme: 'theme', 'call-for-papers': 'cfp', guidelines: 'guidelines', publication: 'publication',
  venue: 'venue', accommodation: 'accommodation', travel: 'travel',
};

export default async function ContentPage({ params }: { params: Promise<{ slug: string; page: string }> }) {
  const { slug, page } = await params;
  const key = MAP[page]; if (!key) notFound();
  const conference = await getConference(slug);
  const content = await getPage(conference.id, key);
  if (!content) notFound();
  return (
    <PageShell title={content.title} eyebrow={conference.acronym}>
      <div className="max-w-4xl"><Markdown>{content.body_md}</Markdown></div>
      {key === 'venue' && conference.map_embed_url && (
        <iframe title="Venue map" src={conference.map_embed_url} className="mt-8 h-96 w-full rounded-lg border border-border" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      )}
    </PageShell>
  );
}
