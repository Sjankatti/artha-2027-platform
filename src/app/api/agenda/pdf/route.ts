import { NextResponse, type NextRequest } from 'next/server';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { createClient } from '@/lib/supabase/server';
import { ansi, hex } from '@/lib/pdf/common';

export async function GET(req: NextRequest) {
  const conferenceId = req.nextUrl.searchParams.get('conference') ?? '';
  const supabase = await createClient();
  const [{ data: conf }, { data: sessions }] = await Promise.all([
    supabase.from('conferences').select('*').eq('id', conferenceId).maybeSingle(),
    supabase.from('conference_sessions').select('title, session_type, starts_at, ends_at, chair_name, conference_rooms(name), session_papers(slot_order, presenter_name, papers(paper_code, title))').eq('conference_id', conferenceId).order('starts_at')]);
  if (!conf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const doc = await PDFDocument.create(); const serif = await doc.embedFont(StandardFonts.TimesRoman), bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  let page = doc.addPage([595.28, 841.89]); let y = 800; const navy = hex(conf.primary_color, '#0B2A5B');
  const t = (d: string) => new Date(d).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const line = (text: string, size = 10, font = serif, color = rgb(0, 0, 0), x = 50) => {
    if (y < 60) { page = doc.addPage([595.28, 841.89]); y = 800; }
    page.drawText(ansi(text).slice(0, 110), { x, y, size, font, color }); y -= size + 5;
  };
  line(`${conf.institution_name} - ${conf.institution_tagline}`, 10, serif, hex(conf.accent_color, '#E8A317'));
  line(conf.acronym, 20, bold, navy); line('Conference Programme', 13, bold); y -= 6;
  let lastDay = '';
  for (const s of sessions ?? []) {
    const d = day(s.starts_at);
    if (d !== lastDay) { y -= 8; line(d, 13, bold, navy); lastDay = d; }
    line(`${t(s.starts_at)}-${t(s.ends_at)}   ${s.title}`, 11, bold);
    const meta = [(s.conference_rooms as unknown as { name: string } | null)?.name, s.chair_name && `Chair: ${s.chair_name}`].filter(Boolean).join(' | ');
    if (meta) line(meta, 9, serif, rgb(0.35, 0.35, 0.35), 110);
    for (const sp of [...(s.session_papers ?? [])].sort((a: { slot_order: number }, b: { slot_order: number }) => a.slot_order - b.slot_order) as unknown as { papers: { paper_code: string; title: string } | null; presenter_name: string | null }[])
      line(`${sp.papers?.paper_code}  ${sp.papers?.title}${sp.presenter_name ? ` - ${sp.presenter_name}` : ''}`, 9, serif, rgb(0, 0, 0), 110);
  }
  return new NextResponse(Buffer.from(await doc.save()), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="agenda.pdf"` } });
}
