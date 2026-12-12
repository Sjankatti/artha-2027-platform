import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const dt = (d: string) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export async function GET(req: NextRequest) {
  const conferenceId = req.nextUrl.searchParams.get('conference') ?? '';
  const supabase = await createClient();
  const [{ data: conf }, { data: sessions }] = await Promise.all([
    supabase.from('conferences').select('acronym, venue_name, venue_address').eq('id', conferenceId).maybeSingle(),
    supabase.from('conference_sessions').select('id, title, description, starts_at, ends_at, chair_name, conference_rooms(name)').eq('conference_id', conferenceId).order('starts_at')]);
  if (!conf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dayananda Sagar University//Conference Platform//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(conf.acronym)}`];
  for (const s of sessions ?? []) {
    const room = (s.conference_rooms as unknown as { name: string } | null)?.name;
    lines.push('BEGIN:VEVENT', `UID:${s.id}@artha-platform`, `DTSTAMP:${dt(new Date().toISOString())}`, `DTSTART:${dt(s.starts_at)}`, `DTEND:${dt(s.ends_at)}`,
      `SUMMARY:${esc(`${conf.acronym}: ${s.title}`)}`, `LOCATION:${esc([room, conf.venue_name, conf.venue_address].filter(Boolean).join(', '))}`,
      `DESCRIPTION:${esc([s.description, s.chair_name && `Chair: ${s.chair_name}`].filter(Boolean).join('\n'))}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return new NextResponse(lines.join('\r\n'), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="${conf.acronym.replace(/\s+/g, '-')}-agenda.ics"` } });
}
