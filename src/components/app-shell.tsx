import Link from 'next/link';
import { InstitutionBrand } from '@/components/site/brand';
import { ThemeToggle } from '@/components/site/theme-toggle';
import { LogOut } from 'lucide-react';

export type NavItem = { href: string; label: string; icon?: React.ReactNode };

export function AppShell({ title, nav, children, userEmail, switcher }: { title: string; nav: NavItem[]; children: React.ReactNode; userEmail?: string | null; switcher?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="border-b border-border bg-muted/30 lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between p-4 lg:block"><InstitutionBrand compact href="/dashboard" />
          <p className="mt-0 text-xs font-semibold uppercase tracking-widest text-muted-foreground lg:mt-4">{title}</p></div>
        {switcher && <div className="px-4 pb-3">{switcher}</div>}
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible" aria-label={title}>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="flex shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm text-foreground/80 hover:bg-muted hover:text-brand">{n.icon}{n.label}</Link>
          ))}
        </nav>
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-end gap-3 border-b border-border px-6 py-3 text-sm">
          <span className="text-muted-foreground">{userEmail}</span><ThemeToggle />
          <form action="/auth/signout" method="post"><button className="flex items-center gap-1 rounded-md px-2 py-1 hover:bg-muted"><LogOut className="h-4 w-4" />Sign out</button></form>
        </header>
        <main className="mx-auto max-w-6xl p-6">{children}</main>
      </div>
    </div>
  );
}

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold text-brand">{title}</h1>{description && <p className="text-sm text-muted-foreground">{description}</p>}</div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
