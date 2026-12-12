import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, getRoles } from '@/lib/auth';
import { AppShell, PageTitle } from '@/components/app-shell';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ActionForm } from '@/components/action-form';
import { formatRange } from '@/lib/utils';
import { createConference } from './actions';

export default async function AdminHome() {
  const { supabase, user } = await requireUser('/admin');
  const roles = await getRoles(user.id);
  const superAdmin = roles.some((r) => r.role === 'super_admin');
  const confIds = roles.filter((r) => ['conference_admin', 'editor'].includes(r.role)).map((r) => r.conference_id!);
  if (!superAdmin && confIds.length === 0) notFound();
  let q = supabase.from('conferences').select('id, slug, acronym, title, start_date, end_date, status, is_public').order('start_date', { ascending: false });
  if (!superAdmin) q = q.in('id', confIds);
  const { data: conferences } = await q;
  return (
    <AppShell title="Administration" userEmail={user.email} nav={[{ href: '/admin', label: 'Conferences' }, { href: '/dashboard', label: 'My dashboard' }]}>
      <PageTitle title="Conferences" description={superAdmin ? 'Super administrator — platform-wide access.' : 'Conferences you manage.'} />
      <div className="grid gap-4 md:grid-cols-2">
        {(conferences ?? []).map((c) => (
          <Link key={c.id} href={`/admin/c/${c.id}`} className="rounded-xl border border-border p-5 transition hover:border-[var(--brand)] hover:shadow">
            <div className="flex items-center justify-between"><p className="font-serif text-xl font-bold text-brand">{c.acronym}</p><Badge tone={c.status === 'active' ? 'green' : 'gray'}>{c.status}{c.is_public ? ' · public' : ''}</Badge></div>
            <p className="mt-1 text-sm">{c.title}</p><p className="mt-2 text-xs text-muted-foreground">{formatRange(c.start_date, c.end_date)}</p>
          </Link>
        ))}
      </div>
      {superAdmin && (
        <Card className="mt-10"><CardHeader><CardTitle>Create a new conference</CardTitle><CardDescription>Optionally clone email templates, certificate rules/templates, fee categories and committees from an existing conference.</CardDescription></CardHeader>
          <CardContent><ActionForm action={createConference} submit="Create conference">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full title"><Input name="title" required placeholder="ARTHA 2028: …" /></Field>
              <Field label="Acronym"><Input name="acronym" required placeholder="ARTHA 2028" /></Field>
              <Field label="URL slug" hint="lowercase-with-dashes"><Input name="slug" required placeholder="artha-2028" /></Field>
              <Field label="Paper ID prefix" hint="Uppercase letters/digits; IDs become PREFIX-001"><Input name="paper_code_prefix" required placeholder="ARTHA2028" /></Field>
              <Field label="Clone settings from"><Select name="clone_from"><option value="">— none —</option>{(conferences ?? []).map((c) => <option key={c.id} value={c.id}>{c.acronym}</option>)}</Select></Field>
            </div>
          </ActionForm></CardContent></Card>
      )}
    </AppShell>
  );
}
