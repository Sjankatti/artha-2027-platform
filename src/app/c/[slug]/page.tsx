/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { CalendarDays, MapPin, FileText, UserPlus, Megaphone, BookOpen } from 'lucide-react';
import { getConference, getDates, getSettings, getPage, windowState } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { buttonVariants } from '@/components/ui/button';
import { Countdown } from '@/components/site/countdown';
import { Markdown } from '@/components/site/markdown';
import { formatDate, formatRange } from '@/lib/utils';
import type { Speaker, Guest, Track } from '@/lib/types';

export const revalidate = 60;

export default async function Home({ params }: { params: Promise<{ slug: string }> }) {
  const conference = await getConference((await params).slug);
  const supabase = await createClient();
  const [dates, settings, about, publication, sp, gu, tr, an] = await Promise.all([
    getDates(conference.id), getSettings(conference.id), getPage(conference.id, 'about'), getPage(conference.id, 'publication'),
    supabase.from('speakers').select('*').eq('conference_id', conference.id).eq('show_on_homepage', true).order('display_order').limit(6),
    supabase.from('conference_guests').select('*').eq('conference_id', conference.id).eq('show_on_homepage', true).order('display_order').limit(4),
    supabase.from('conference_tracks').select('*').eq('conference_id', conference.id).eq('is_active', true).order('display_order'),
    supabase.from('conference_announcements').select('*').eq('conference_id', conference.id).order('is_pinned', { ascending: false }).order('published_at', { ascending: false }).limit(4),
  ]);
  const w = windowState(dates, settings);
  const b = `/c/${conference.slug}`;
  const speakers = (sp.data ?? []) as Speaker[], guests = (gu.data ?? []) as Guest[], tracks = (tr.data ?? []) as Track[];
  const countdownTarget = w.conferenceStart && +new Date(w.conferenceStart) > Date.now() ? { t: w.conferenceStart, l: 'Conference begins in' } : w.nextDate ? { t: w.nextDate.date_value, l: w.nextDate.label } : null;

  return (
    <>
      <section className="hero-pattern relative overflow-hidden text-white">
        {conference.banner_url && <img src={conference.banner_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-20" />}
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 md:py-24 lg:grid-cols-[1.4fr_1fr]">
          <div>
            {conference.logo_url && <img src={conference.logo_url} alt={`${conference.acronym} logo`} className="mb-5 h-16 w-auto" />}
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-accent">{conference.institution_name} · {conference.institution_tagline}</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight md:text-5xl">{conference.acronym}</h1>
            <p className="mt-3 text-xl text-white/90 md:text-2xl">{conference.title.replace(`${conference.acronym}: `, '')}</p>
            {conference.theme && <p className="mt-4 max-w-2xl text-white/75">Theme: <span className="text-white">{conference.theme}</span></p>}
            <div className="mt-6 flex flex-wrap gap-5 text-sm text-white/85">
              <span className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-accent" />{formatRange(conference.start_date, conference.end_date)}</span>
              <span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-accent" />{conference.venue_name}{conference.venue_address ? `, ${conference.venue_address}` : ''}</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={w.submissionOpen ? '/dashboard/submit?c=' + conference.slug : `${b}/call-for-papers`} className={buttonVariants({ variant: 'accent', size: 'lg' })}>
                <FileText className="h-4 w-4" />{w.submissionOpen ? 'Submit Paper' : 'Call for Papers'}
              </Link>
              <Link href={`/dashboard/register?c=${conference.slug}`} className={buttonVariants({ variant: 'outline', size: 'lg' }) + ' border-white/40 bg-transparent text-white hover:bg-white/10'}>
                <UserPlus className="h-4 w-4" />{w.registrationOpen ? 'Register Now' : 'Registration'}
              </Link>
            </div>
          </div>
          <div className="flex flex-col justify-center gap-6 rounded-xl border border-white/15 bg-white/5 p-6 backdrop-blur">
            {countdownTarget && <Countdown target={countdownTarget.t} label={countdownTarget.l} />}
            <ul className="space-y-2 text-sm">
              {dates.slice(0, 6).map((d) => (
                <li key={d.id} className="flex justify-between gap-4 border-b border-white/10 pb-2">
                  <span className="text-white/80">{d.label}</span>
                  <span className="font-medium text-white">{d.is_extended && <span className="mr-1 text-accent">Extended:</span>}{formatDate(d.date_value)}</span>
                </li>
              ))}
            </ul>
            <Link href={`${b}/dates`} className="text-sm text-accent hover:underline">All important dates →</Link>
          </div>
        </div>
      </section>

      {(an.data?.length ?? 0) > 0 && (
        <section className="border-b border-border bg-amber-50 dark:bg-amber-950/30">
          <div className="mx-auto max-w-7xl space-y-2 px-4 py-4">
            {an.data!.map((a) => (
              <p key={a.id} className="flex items-start gap-2 text-sm"><Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span><b>{a.title}</b>{a.body ? ` — ${a.body}` : ''} {a.link_url && <a className="text-brand underline" href={a.link_url} rel="noopener noreferrer">More</a>}</span></p>
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto max-w-7xl space-y-20 px-4 py-16">
        <section className="grid gap-10 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <h2 className="text-3xl font-bold text-brand">About the Conference</h2>
            <div className="mt-5">{about ? <Markdown>{about.body_md}</Markdown> : <p>{conference.description}</p>}</div>
          </div>
          <div className="rounded-xl border border-border bg-muted/40 p-6">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-brand"><BookOpen className="h-5 w-5" />Publication</h3>
            <div className="mt-3 text-sm">{publication ? <Markdown>{publication.body_md}</Markdown> : 'Details to be announced.'}</div>
          </div>
        </section>

        {guests.length > 0 && (
          <section>
            <h2 className="text-3xl font-bold text-brand">Chief Guests &amp; Dignitaries</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{guests.map((g) => <PersonCard key={g.id} name={g.name} photo={g.photo_url} line1={g.guest_role} line2={[g.designation, g.institution].filter(Boolean).join(', ')} />)}</div>
          </section>
        )}

        {speakers.length > 0 && (
          <section>
            <div className="flex items-end justify-between"><h2 className="text-3xl font-bold text-brand">Speakers</h2><Link href={`${b}/speakers`} className="text-sm text-brand hover:underline">All speakers →</Link></div>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{speakers.map((s) => <PersonCard key={s.id} name={s.name} photo={s.photo_url} line1={s.category} line2={[s.designation, s.institution, s.country].filter(Boolean).join(', ')} line3={s.talk_title} />)}</div>
          </section>
        )}

        <section>
          <div className="flex items-end justify-between"><h2 className="text-3xl font-bold text-brand">Conference Tracks</h2><Link href={`${b}/tracks`} className="text-sm text-brand hover:underline">Track details →</Link></div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tracks.map((t, i) => (
              <div key={t.id} className="rounded-lg border border-border p-5 transition hover:border-[var(--accent)] hover:shadow">
                <span className="font-serif text-3xl font-bold text-accent">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-2 font-semibold">{t.title}</h3>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

function PersonCard({ name, photo, line1, line2, line3 }: { name: string; photo: string | null; line1: string; line2?: string; line3?: string | null }) {
  return (
    <div className="rounded-xl border border-border p-5 text-center">
      <div className="mx-auto h-28 w-28 overflow-hidden rounded-full border-4 border-[var(--accent)] bg-muted">
        {photo ? <img src={photo} alt={name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center font-serif text-3xl text-brand">{name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</div>}
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-accent">{line1}</p>
      <h3 className="mt-1 font-serif text-lg font-semibold">{name}</h3>
      {line2 && <p className="text-sm text-muted-foreground">{line2}</p>}
      {line3 && <p className="mt-2 text-sm italic">“{line3}”</p>}
    </div>
  );
}
