import Link from 'next/link';
import { Menu } from 'lucide-react';
import { InstitutionBrand } from './brand';
import { ThemeToggle } from './theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import type { Conference } from '@/lib/types';
import { getUser } from '@/lib/auth';

const NAV = [
  ['About', 'about'], ['Tracks', 'tracks'], ['Dates', 'dates'], ['Speakers', 'speakers'], ['Call for Papers', 'call-for-papers'],
  ['Registration', 'registration'], ['Agenda', 'agenda'], ['Publication', 'publication'], ['Committees', 'committees'], ['Contact', 'contact'],
] as const;

export async function SiteHeader({ conference }: { conference: Conference }) {
  const { user } = await getUser();
  const base = `/c/${conference.slug}`;
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <InstitutionBrand logo={conference.institution_logo_url} name={conference.institution_name} tagline={conference.institution_tagline} href={base} />
        <nav className="hidden items-center gap-1 xl:flex" aria-label="Conference">
          {NAV.map(([label, p]) => (
            <Link key={p} href={`${base}/${p}`} className="rounded-md px-2.5 py-2 text-sm text-foreground/80 hover:bg-muted hover:text-brand">{label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href={user ? '/dashboard' : `/login?next=${base}`} className={buttonVariants({ size: 'sm' })}>{user ? 'Dashboard' : 'Login'}</Link>
          <details className="relative xl:hidden">
            <summary className="list-none rounded-md p-2 hover:bg-muted" aria-label="Menu"><Menu className="h-5 w-5" /></summary>
            <div className="absolute right-0 mt-2 w-56 rounded-md border border-border bg-background p-2 shadow-lg">
              {NAV.map(([label, p]) => <Link key={p} href={`${base}/${p}`} className="block rounded px-3 py-2 text-sm hover:bg-muted">{label}</Link>)}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
