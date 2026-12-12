import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { chat } from '@/lib/ai/llm';
import { PROMPTS } from '@/lib/ai/prompts';
import { formatDate, formatRange, money, humanize } from '@/lib/utils';
import { rateLimit } from '@/lib/rate-limit';

const Body = z.object({ conferenceId: z.uuid(), message: z.string().min(1).max(500),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(2000) })).max(10).optional() });

const PERSONAL = /\b(my|mine|i)\b.*\b(paper|submission|status|registration|payment|certificate|review|accepted|rejected)\b|\bis my\b/i;

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local';
  if (!rateLimit(`chat:${ip}`, 20, 60_000)) return NextResponse.json({ error: 'Too many questions — please wait a minute.' }, { status: 429 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const { conferenceId, message, history = [] } = parsed.data;
  const supabase = await createClient();
  const { data: conf } = await supabase.from('conferences').select('*').eq('id', conferenceId).maybeSingle();
  if (!conf) return NextResponse.json({ error: 'Conference not found' }, { status: 404 });

  // Personal queries are answered from the database for the authenticated user — never by the LLM.
  if (PERSONAL.test(message)) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ answer: 'For questions about your own paper, registration or certificate, please sign in first — then ask again and I will look it up securely.' });
    const [{ data: papers }, { data: reg }, { data: certs }] = await Promise.all([
      supabase.from('papers').select('paper_code, title, status').eq('conference_id', conferenceId).eq('submitter_id', user.id),
      supabase.from('registrations').select('registration_code, status, payment_status').eq('conference_id', conferenceId).eq('user_id', user.id).maybeSingle(),
      supabase.from('certificates').select('serial_number, cert_type').eq('conference_id', conferenceId).eq('recipient_user_id', user.id),
    ]);
    const lines = [
      ...(papers?.length ? papers.map((p) => `• ${p.paper_code ?? 'Draft'} “${p.title}”: ${humanize(p.status)}`) : ['• You have no papers in this conference.']),
      reg ? `• Registration ${reg.registration_code}: ${humanize(reg.status)} (payment ${humanize(reg.payment_status)})` : '• You are not registered yet.',
      certs?.length ? `• Certificates: ${certs.map((c) => `${humanize(c.cert_type)} (${c.serial_number})`).join(', ')}` : '• No certificates issued yet.',
    ];
    return NextResponse.json({ answer: `Here is your current record (from the conference database):\n${lines.join('\n')}\n\nDetails are in your dashboard.`, source: 'database' });
  }

  // Facts from structured, admin-approved data
  const [{ data: dates }, { data: tracks }, { data: cats }, { data: speakers }, { data: guests }, { data: chunks }] = await Promise.all([
    supabase.from('conference_dates').select('label, date_value, is_extended').eq('conference_id', conferenceId).order('display_order'),
    supabase.from('conference_tracks').select('title').eq('conference_id', conferenceId).eq('is_active', true).order('display_order'),
    supabase.from('registration_categories').select('name, fee_amount, early_bird_fee, currency').eq('conference_id', conferenceId).eq('is_active', true),
    supabase.from('speakers').select('name, category, institution, talk_title').eq('conference_id', conferenceId),
    supabase.from('conference_guests').select('name, guest_role, designation').eq('conference_id', conferenceId),
    supabase.rpc('search_knowledge', { conf: conferenceId, q: message, k: 6 }),
  ]);
  const context = [
    `Conference: ${conf.title} (${conf.acronym}). Dates: ${formatRange(conf.start_date, conf.end_date)}. Venue: ${conf.venue_name ?? ''} ${conf.venue_address ?? ''}. Organiser: ${conf.institution_name}.`,
    `Important dates (IST): ${(dates ?? []).map((d) => `${d.label}: ${formatDate(d.date_value)}${d.is_extended ? ' (extended)' : ''}`).join('; ')}.`,
    `Tracks: ${(tracks ?? []).map((t) => t.title).join('; ')}.`,
    `Registration fees: ${(cats ?? []).map((c) => `${c.name}: ${Number(c.fee_amount) ? money(c.fee_amount, c.currency) : 'complimentary'}${c.early_bird_fee != null ? ` (early-bird ${money(c.early_bird_fee, c.currency)})` : ''}`).join('; ')}.`,
    `Speakers: ${(speakers ?? []).map((s) => `${s.name} (${s.category}${s.institution ? `, ${s.institution}` : ''})`).join('; ')}.`,
    `Chief guests: ${(guests ?? []).map((g) => `${g.name} — ${g.guest_role}`).join('; ')}.`,
    `Website pages: /c/${conf.slug}/call-for-papers, /registration, /dates, /tracks, /speakers, /venue, /faqs, /verify (certificate verification).`,
    ...((chunks ?? []) as { title: string; content: string }[]).map((c) => `[${c.title}] ${c.content}`),
  ].join('\n');

  try {
    const answer = await chat([
      { role: 'system', content: `${PROMPTS.chatbot}\n\nCONTEXT:\n${context}` },
      ...history.slice(-6).filter((h) => h.content !== message),
      { role: 'user', content: message },
    ], { conferenceId, feature: 'chatbot' });
    return NextResponse.json({ answer });
  } catch (e) {
    return NextResponse.json({ answer: `The AI assistant is unavailable right now (${(e as Error).message}). Please see the FAQs page or contact the secretariat.` });
  }
}
