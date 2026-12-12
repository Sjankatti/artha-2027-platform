import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { letterResponse } from '@/lib/letters';
import { formatDate, siteUrl } from '@/lib/utils';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: pub } = await supabase.from('published_papers').select('*, papers(paper_code, conference_id)').eq('paper_id', id).maybeSingle();
  if (!pub) return NextResponse.json({ error: 'Not published yet' }, { status: 404 });
  const [{ data: conf }, { data: proc }] = await Promise.all([
    supabase.from('conferences').select('*').eq('id', pub.conference_id).single(),
    supabase.from('proceedings').select('*').eq('conference_id', pub.conference_id).limit(1).maybeSingle()]);
  const table: [string, string][] = [['Paper ID', pub.papers?.paper_code ?? ''], ['Title', pub.title], ['Authors', pub.authors_display], ['Proceedings', proc?.title ?? '']];
  if (proc?.publisher) table.push(['Publisher', proc.publisher]); if (proc?.isbn) table.push(['ISBN', proc.isbn]); if (proc?.issn) table.push(['ISSN', proc.issn]);
  if (pub.page_start) table.push(['Pages', `${pub.page_start}-${pub.page_end}`]); if (pub.doi) table.push(['DOI', pub.doi]);
  table.push(['Publication ID', pub.publication_identifier ?? '']); table.push(['Published on', formatDate(pub.published_on)]);
  return letterResponse(conf, `${pub.papers?.paper_code}-publication.pdf`, { heading: 'PUBLICATION CONFIRMATION', reference: `${pub.papers?.paper_code}/PUB`,
    paragraphs: ['This is to confirm that the following paper has been published in the conference proceedings with the details below.'], table,
    signOff: { name: 'Publication Chair', designation: `${conf.acronym}, ${conf.institution_name}` }, verifyUrl: siteUrl(`/c/${conf.slug}/proceedings`) });
}
