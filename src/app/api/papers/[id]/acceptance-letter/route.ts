import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { letterResponse } from '@/lib/letters';
import { formatRange, humanize, siteUrl } from '@/lib/utils';

const OK = ['accepted', 'conditionally_accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready', 'published'];

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from('papers').select('*, conference_tracks(title), paper_authors(full_name, author_order, is_corresponding)').eq('id', id).maybeSingle();
  if (!p || !OK.includes(p.status)) return NextResponse.json({ error: 'Acceptance letter not available' }, { status: 404 });
  const { data: conf } = await supabase.from('conferences').select('*').eq('id', p.conference_id).single();
  const authors = [...p.paper_authors].sort((a, b) => a.author_order - b.author_order);
  const corr = authors.find((a) => a.is_corresponding) ?? authors[0];
  return letterResponse(conf, `${p.paper_code}-acceptance.pdf`, {
    heading: 'LETTER OF ACCEPTANCE', reference: `${p.paper_code}/ACC`,
    paragraphs: [`Dear ${corr?.full_name},`,
      `On behalf of the Technical Program Committee, we are pleased to inform you that the following paper has been ${p.status === 'conditionally_accepted' ? 'conditionally accepted' : 'accepted'} for presentation at ${conf.title}, to be held on ${formatRange(conf.start_date, conf.end_date)} at ${conf.venue_name ?? 'Dayananda Sagar University'}.`,
      'Please complete registration, and upload the camera-ready manuscript and signed copyright form through your dashboard before the camera-ready deadline. At least one author must register and present the paper.'],
    table: [['Paper ID', p.paper_code], ['Title', p.title], ['Authors', authors.map((a) => a.full_name).join(', ')], ['Track', p.conference_tracks?.title ?? ''], ['Decision', humanize(p.status === 'camera_ready_pending' ? 'accepted' : p.status)]],
    signOff: { name: 'Programme Chair', designation: `${conf.acronym}, ${conf.institution_name}` }, verifyUrl: siteUrl(`/c/${conf.slug}`),
  });
}
