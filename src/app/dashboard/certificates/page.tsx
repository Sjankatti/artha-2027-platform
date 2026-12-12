import { requireUser } from '@/lib/auth';
import { PageTitle } from '@/components/app-shell';
import { Table, THead, TBody, TR, TH, TD, Empty } from '@/components/ui/table';
import { formatDate, humanize } from '@/lib/utils';

export default async function Certificates() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from('certificates').select('id, serial_number, cert_type, issued_at, status, conferences(acronym, slug), papers(paper_code)').eq('recipient_user_id', user.id).order('issued_at', { ascending: false });
  return (
    <>
      <PageTitle title="My certificates" description="Certificates appear here once eligibility (registration, payment, attendance, presentation) is verified by the organizers." />
      {(data ?? []).length === 0 ? <Empty title="No certificates yet" /> : (
        <Table><THead><tr><TH>Certificate</TH><TH>Type</TH><TH>Conference</TH><TH>Issued</TH><TH /></tr></THead>
          <TBody>{data!.map((c) => {
            const conf = c.conferences as unknown as { acronym: string; slug: string };
            return <TR key={c.id}><TD className="font-mono text-xs">{c.serial_number}</TD><TD>{humanize(c.cert_type)}{(c.papers as unknown as { paper_code: string } | null)?.paper_code ? ` · ${(c.papers as unknown as { paper_code: string }).paper_code}` : ''}</TD>
              <TD>{conf?.acronym}</TD><TD>{formatDate(c.issued_at)}</TD>
              <TD className="space-x-3 text-right"><a className="text-brand underline" href={`/api/certificates/${c.id}/download`}>Download PDF</a>
                <a className="text-brand underline" href={`/c/${conf?.slug}/verify?q=${c.serial_number}`}>Verify</a></TD></TR>;
          })}</TBody></Table>
      )}
    </>
  );
}
