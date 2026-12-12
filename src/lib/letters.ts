import 'server-only';
import { NextResponse } from 'next/server';
import { renderLetter } from '@/lib/pdf/letter';
import { formatDate, formatRange } from '@/lib/utils';

export async function letterResponse(conf: Record<string, string | null>, filename: string, opts: Omit<Parameters<typeof renderLetter>[0], 'institution' | 'tagline' | 'logo' | 'conferenceTitle' | 'date' | 'primary' | 'accent'>) {
  const bytes = await renderLetter({ institution: conf.institution_name ?? 'Dayananda Sagar University', tagline: conf.institution_tagline, logo: conf.institution_logo_url,
    conferenceTitle: `${conf.title} · ${formatRange(conf.start_date, conf.end_date)}`, date: formatDate(new Date()), primary: conf.primary_color, accent: conf.accent_color, ...opts });
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'private, no-store' } });
}
