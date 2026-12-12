import Link from 'next/link';
import { getConference, getDates, getPage, getSettings, windowState } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { Markdown } from '@/components/site/markdown';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { buttonVariants } from '@/components/ui/button';
import { formatDate, money } from '@/lib/utils';

export default async function Registration({ params }: { params: Promise<{ slug: string }> }) {
  const c = await getConference((await params).slug);
  const [dates, settings, fees, { data: cats }] = await Promise.all([getDates(c.id), getSettings(c.id), getPage(c.id, 'fees'),
    (await createClient()).from('registration_categories').select('*').eq('conference_id', c.id).eq('is_active', true).order('display_order')]);
  const w = windowState(dates, settings);
  const eb = dates.find((d) => d.date_key === 'early_bird_deadline');
  return (
    <PageShell title="Registration & Fees" eyebrow={c.acronym}>
      {fees && <div className="mb-8 max-w-4xl"><Markdown>{fees.body_md}</Markdown></div>}
      <Table>
        <THead><tr><TH>Category</TH><TH>Type</TH>{eb && <TH>Early bird (till {formatDate(eb.date_value)})</TH>}<TH>Regular fee</TH></tr></THead>
        <TBody>
          {(cats ?? []).map((r) => (
            <TR key={r.id}><TD className="font-medium">{r.name}</TD><TD>{r.is_author ? 'Author' : 'Participant'}</TD>
              {eb && <TD>{r.early_bird_fee != null ? money(r.early_bird_fee, r.currency) : '—'}</TD>}<TD>{Number(r.fee_amount) === 0 ? 'Complimentary' : money(r.fee_amount, r.currency)}</TD></TR>
          ))}
        </TBody>
      </Table>
      <p className="mt-3 text-xs text-muted-foreground">Fees are calculated automatically at registration based on category and date. Applicable taxes, if any, are shown on the invoice.</p>
      <div className="mt-8">
        {w.registrationOpen
          ? <Link href={`/dashboard/register?c=${c.slug}`} className={buttonVariants({ size: 'lg' })}>Register now</Link>
          : <p className="font-medium text-muted-foreground">Registration is currently closed.</p>}
      </div>
    </PageShell>
  );
}
