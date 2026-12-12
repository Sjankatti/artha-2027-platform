import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('paper') ?? ''; const format = req.nextUrl.searchParams.get('format') ?? 'bibtex';
  const supabase = await createClient();
  const { data: p } = await supabase.from('published_papers').select('*, papers(paper_code)').eq('id', id).maybeSingle();
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data: proc } = await supabase.from('proceedings').select('title, publisher, isbn, publication_year').eq('conference_id', p.conference_id).eq('is_published', true).maybeSingle();
  const year = proc?.publication_year ?? (p.published_on ? new Date(p.published_on).getFullYear() : new Date().getFullYear());
  const authors: string[] = p.authors_display.split(/,\s*/);
  if (format === 'apa') {
    const apa = `${authors.join(', ')} (${year}). ${p.title}. In ${proc?.title ?? 'Conference Proceedings'}${p.page_start ? ` (pp. ${p.page_start}–${p.page_end})` : ''}.${proc?.publisher ? ` ${proc.publisher}.` : ''}${p.doi ? ` https://doi.org/${p.doi}` : ''}`;
    return new NextResponse(apa, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  const key = `${(authors[0] ?? 'author').split(' ').pop()?.toLowerCase().replace(/[^a-z]/g, '')}${year}${(p.papers?.paper_code ?? '').replace(/\W/g, '')}`;
  const esc = (s: string) => s.replace(/[{}]/g, '');
  const fields = [['title', `{${esc(p.title)}}`], ['author', authors.map(esc).join(' and ')], ['booktitle', esc(proc?.title ?? '')], ['year', String(year)],
    ...(p.page_start ? [['pages', `${p.page_start}--${p.page_end}`]] : []), ...(proc?.publisher ? [['publisher', esc(proc.publisher)]] : []),
    ...(proc?.isbn ? [['isbn', proc.isbn]] : []), ...(p.doi ? [['doi', p.doi]] : [])];
  const bib = `@inproceedings{${key},\n${fields.map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}\n`;
  return new NextResponse(bib, { headers: { 'Content-Type': 'application/x-bibtex; charset=utf-8', 'Content-Disposition': `attachment; filename="${key}.bib"` } });
}
