import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { letterResponse } from '@/lib/letters';
import { formatDateTime, siteUrl } from '@/lib/utils';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from('papers').select('*, conference_tracks(title), paper_authors(full_name, author_order)').eq('id', id).maybeSingle();
  if (!p?.paper_code) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const { data: conf } = await supabase.from('conferences').select('*').eq('id', p.conference_id).single();
  return letterResponse(conf, `${p.paper_code}-submission-receipt.pdf`, {
    heading: 'SUBMISSION RECEIPT', reference: p.paper_code,
    paragraphs: [`This acknowledges receipt of the following submission to ${conf.title}. The paper will undergo double-blind peer review.`],
    table: [['Paper ID', p.paper_code], ['Title', p.title], ['Authors', [...p.paper_authors].sort((a, b) => a.author_order - b.author_order).map((a) => a.full_name).join(', ')],
      ['Track', p.conference_tracks?.title ?? ''], ['Type', p.paper_type], ['Submitted', `${formatDateTime(p.submitted_at)} IST`], ['Version', `v${p.current_version}`]],
    verifyUrl: siteUrl(`/c/${conf.slug}`),
  });
}
