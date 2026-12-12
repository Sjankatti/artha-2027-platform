import Link from 'next/link';
import type { Conference } from '@/lib/types';
import { formatRange } from '@/lib/utils';

export function SiteFooter({ conference }: { conference: Conference }) {
  const b = `/c/${conference.slug}`;
  const links = [['Important Dates', 'dates'], ['Submission Guidelines', 'guidelines'], ['Registration Fees', 'registration'], ['Proceedings', 'proceedings'],
    ['Accepted Papers', 'accepted-papers'], ['Workshops', 'workshops'], ['Venue', 'venue'], ['Accommodation', 'accommodation'], ['FAQs', 'faqs'], ['Verify Certificate', 'verify']];
  return (
    <footer className="mt-20 bg-brand text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 md:grid-cols-3">
        <div>
          <p className="font-serif text-xl font-bold">{conference.acronym}</p>
          <p className="mt-2 text-sm text-white/75">{conference.title}</p>
          <p className="mt-3 text-sm text-accent">{formatRange(conference.start_date, conference.end_date)}</p>
          <p className="text-sm text-white/75">{conference.venue_name}{conference.venue_address ? `, ${conference.venue_address}` : ''}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          {links.map(([l, p]) => <Link key={p} href={`${b}/${p}`} className="text-white/80 hover:text-accent">{l}</Link>)}
        </div>
        <div className="text-sm text-white/75">
          <p className="font-serif text-base font-semibold text-white">{conference.institution_name}</p>
          <p className="text-xs uppercase tracking-[0.18em] text-accent">{conference.institution_tagline}</p>
          <p className="mt-3">Organised by Dayananda Sagar University, Bengaluru, Karnataka, India.</p>
          <p className="mt-3"><Link href="/admin" className="underline-offset-4 hover:underline">Admin login</Link></p>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">© {new Date().getFullYear()} {conference.institution_name}. All rights reserved.</div>
    </footer>
  );
}
