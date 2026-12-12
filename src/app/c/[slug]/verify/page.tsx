import { ShieldCheck, ShieldX } from 'lucide-react';
import { getConference } from '@/lib/conference';
import { createClient } from '@/lib/supabase/server';
import { PageShell } from '@/components/site/page-shell';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { formatDate, humanize } from '@/lib/utils';

export default async function Verify({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const c = await getConference((await params).slug);
  const q = ((await searchParams).q ?? '').trim().slice(0, 64);
  let result: { serial_number: string; recipient_name: string; cert_type: string; conference_title: string; issued_at: string; status: string; paper_code: string | null } | null | undefined;
  if (q) {
    const { data } = await (await createClient()).rpc('verify_certificate', { p_value: q });
    result = data?.[0] ?? null;
  }
  return (
    <PageShell title="Certificate Verification" eyebrow={c.acronym} intro="Enter the certificate number or scan the QR code printed on the certificate.">
      <form className="flex max-w-xl gap-2"><Input name="q" defaultValue={q} placeholder="e.g. ARTHA2027-CERT-000123" aria-label="Certificate number" required /><Button>Verify</Button></form>
      {result === null && <div className="mt-8 flex max-w-xl items-center gap-3 rounded-xl border border-red-300 bg-red-50 p-5 text-red-900 dark:bg-red-950 dark:text-red-100"><ShieldX className="h-8 w-8" /><p>No certificate matches <b>{q}</b>. Please check the number.</p></div>}
      {result && (
        <div className={`mt-8 max-w-xl rounded-xl border p-6 ${result.status === 'revoked' ? 'border-red-300 bg-red-50 dark:bg-red-950' : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950'}`}>
          <p className="flex items-center gap-2 text-lg font-semibold">{result.status === 'revoked' ? <><ShieldX className="h-6 w-6 text-red-600" />Certificate revoked</> : <><ShieldCheck className="h-6 w-6 text-emerald-600" />Valid certificate</>}</p>
          <dl className="mt-4 space-y-1 text-sm">
            <div><dt className="inline font-medium">Issued to: </dt><dd className="inline">{result.recipient_name}</dd></div>
            <div><dt className="inline font-medium">Type: </dt><dd className="inline">{humanize(result.cert_type)}</dd></div>
            <div><dt className="inline font-medium">Conference: </dt><dd className="inline">{result.conference_title}</dd></div>
            {result.paper_code && <div><dt className="inline font-medium">Paper: </dt><dd className="inline">{result.paper_code}</dd></div>}
            <div><dt className="inline font-medium">Certificate No.: </dt><dd className="inline font-mono">{result.serial_number}</dd></div>
            <div><dt className="inline font-medium">Issued on: </dt><dd className="inline">{formatDate(result.issued_at)}</dd></div>
          </dl>
        </div>
      )}
    </PageShell>
  );
}
