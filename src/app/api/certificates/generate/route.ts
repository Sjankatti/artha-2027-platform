import { NextResponse, type NextRequest } from 'next/server';
import { staffCheck } from '@/lib/auth';
import { issueOne, type Recipient } from '@/lib/certificates';
import { processQueue } from '@/lib/email';
import { siteUrl } from '@/lib/utils';

export const maxDuration = 300;
const ACCEPTED = ['accepted', 'conditionally_accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready', 'published'];

export async function POST(req: NextRequest) {
  const { conferenceId, templateId, email } = await req.json().catch(() => ({}));
  const auth = await staffCheck(conferenceId, true);
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const db = auth.supabase;
  const [{ data: conf }, { data: tpl }] = await Promise.all([
    db.from('conferences').select('*').eq('id', conferenceId).single(),
    db.from('certificate_templates').select('*').eq('id', templateId).eq('conference_id', conferenceId).single(),
  ]);
  if (!conf || !tpl) return NextResponse.json({ error: 'Template not found' }, { status: 404 });
  const type = tpl.cert_type as string;

  // 1. Candidate recipients by certificate type
  const candidates: (Recipient & { checkReg?: boolean })[] = [];
  if (['participation', 'workshop'].includes(type)) {
    const { data } = await db.from('registrations').select('id, user_id, full_name, institution, email, registration_code').eq('conference_id', conferenceId).neq('status', 'cancelled');
    for (const r of data ?? []) candidates.push({ name: r.full_name, institution: r.institution, userId: r.user_id, registrationId: r.id, email: r.email, extra: { registration_id: r.registration_code }, checkReg: true });
  } else if (['paper_presentation', 'best_paper'].includes(type)) {
    const { data: papers } = await db.from('papers').select('id, submitter_id, status').eq('conference_id', conferenceId).in('status', ACCEPTED);
    const { data: regs } = await db.from('registrations').select('id, user_id, full_name, institution, email, registration_code, paper_ids').eq('conference_id', conferenceId).neq('status', 'cancelled');
    for (const p of papers ?? []) {
      const reg = (regs ?? []).find((r) => (r.paper_ids ?? []).includes(p.id)) ?? (regs ?? []).find((r) => r.user_id === p.submitter_id);
      if (reg) candidates.push({ name: reg.full_name, institution: reg.institution, userId: reg.user_id, registrationId: reg.id, paperId: p.id, email: reg.email, extra: { registration_id: reg.registration_code }, checkReg: true });
    }
  } else if (type === 'reviewer') {
    const { data } = await db.from('paper_reviewer_assignments').select('reviewer_id, profiles!paper_reviewer_assignments_reviewer_id_fkey(full_name, institution, email)').eq('conference_id', conferenceId).eq('status', 'completed');
    const seen = new Set<string>();
    for (const a of data ?? []) { if (seen.has(a.reviewer_id)) continue; seen.add(a.reviewer_id); const pr = a.profiles as unknown as { full_name: string; institution: string; email: string }; candidates.push({ name: pr.full_name, institution: pr.institution, userId: a.reviewer_id, email: pr.email }); }
  } else if (['keynote_speaker', 'invited_speaker'].includes(type)) {
    const { data } = await db.from('speakers').select('name, institution, user_id').eq('conference_id', conferenceId).eq('category', type === 'keynote_speaker' ? 'Keynote Speaker' : 'Invited Speaker');
    for (const s of data ?? []) if (!/to be announced/i.test(s.name)) candidates.push({ name: s.name, institution: s.institution, userId: s.user_id });
  } else if (type === 'session_chair') {
    const { data } = await db.from('conference_sessions').select('chair_name, chair_user_id').eq('conference_id', conferenceId).not('chair_name', 'is', null);
    for (const s of new Map((data ?? []).map((x) => [x.chair_name, x])).values()) candidates.push({ name: s.chair_name!, userId: s.chair_user_id });
  } else if (['organizing_committee', 'volunteer'].includes(type)) {
    const { data } = await db.from('committee_members').select('name, institution, user_id, conference_committees(name)').eq('conference_id', conferenceId);
    for (const m of data ?? []) {
      const cname = (m.conference_committees as unknown as { name: string })?.name ?? '';
      if (type === 'volunteer' ? /volunteer/i.test(cname) : !/volunteer/i.test(cname)) candidates.push({ name: m.name, institution: m.institution, userId: m.user_id });
    }
  }

  // 2. Skip already-issued
  const { data: existing } = await db.from('certificates').select('cert_type, registration_id, paper_id, recipient_name').eq('conference_id', conferenceId).eq('cert_type', type).neq('status', 'revoked');
  const key = (r: { registration_id?: string | null; paper_id?: string | null; recipient_name?: string }) => `${r.registration_id ?? ''}|${r.paper_id ?? ''}|${r.registration_id ? '' : r.recipient_name}`;
  const issued = new Set((existing ?? []).map(key));

  let generated = 0, skipped = 0, ineligible = 0; const errors: string[] = [];
  for (const c of candidates) {
    if (issued.has(key({ registration_id: c.registrationId, paper_id: c.paperId, recipient_name: c.name }))) { skipped++; continue; }
    if (c.checkReg && c.registrationId) {
      const { data: el } = await db.rpc('check_certificate_eligibility', { p_reg: c.registrationId, p_type: type, p_paper: c.paperId ?? null });
      if (!el?.[0]?.eligible) { ineligible++; continue; }
    }
    try {
      const cert = await issueOne(db, conf, tpl, c);
      generated++;
      if (email && c.email) await db.from('notification_queue').insert({ conference_id: conferenceId, template_key: 'certificate_available', to_email: c.email, to_name: c.name,
        subject: 'Your certificate is ready', body_html: '', variables: { participant_name: c.name, certificate_link: siteUrl('/dashboard/certificates'), certificate_serial: cert.serial_number } });
    } catch (e) { errors.push(`${c.name}: ${(e as Error).message}`); }
  }
  if (email) { processQueue(50).catch(() => {}); await db.from('certificates').update({ emailed_at: new Date().toISOString() }).eq('conference_id', conferenceId).eq('cert_type', type).is('emailed_at', null); }
  return NextResponse.json({ generated, skipped, ineligible, errors });
}
