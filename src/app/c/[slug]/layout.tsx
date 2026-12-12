import type { Metadata } from 'next';
import { getConference, getSettings } from '@/lib/conference';
import { SiteHeader } from '@/components/site/header';
import { SiteFooter } from '@/components/site/footer';
import { Chatbot } from '@/components/site/chatbot';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const c = await getConference((await params).slug);
  return { title: { default: c.acronym, template: `%s · ${c.acronym}` }, description: c.description ?? c.title };
}

export default async function ConferenceLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const conference = await getConference((await params).slug);
  const settings = await getSettings(conference.id);
  const style = { '--brand': conference.primary_color ?? '#0B2A5B', '--accent': conference.accent_color ?? '#E8A317' } as React.CSSProperties;
  return (
    <div style={style} className="flex min-h-screen flex-col">
      <SiteHeader conference={conference} />
      <main className="flex-1">{children}</main>
      <SiteFooter conference={conference} />
      {(settings?.chatbot_enabled ?? true) && <Chatbot conferenceId={conference.id} acronym={conference.acronym} />}
    </div>
  );
}
