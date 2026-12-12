import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { renderCertificate, type LayoutItem } from '@/lib/pdf/certificate';
import { createAdminClient } from '@/lib/supabase/admin';
import { formatDate, formatRange, humanize, siteUrl } from '@/lib/utils';
import type { CertType } from '@/lib/types';

const BODY: Record<string, string> = {
  participation: 'has participated in',
  paper_presentation: 'has presented the paper "{{paper_title}}" ({{paper_id}}) at',
  best_paper: 'has received the Best Paper Award for "{{paper_title}}" at',
  keynote_speaker: 'delivered a keynote address at',
  invited_speaker: 'delivered an invited talk at',
  reviewer: 'has served as a peer reviewer for',
  session_chair: 'has chaired a technical session at',
  organizing_committee: 'has served on the organizing committee of',
  volunteer: 'has served as a volunteer at',
  workshop: 'has participated in the workshop at',
};

export interface Recipient { name: string; institution?: string | null; userId?: string | null; registrationId?: string | null; paperId?: string | null; email?: string | null; extra?: Record<string, string> }

export async function buildPdf(conference: Record<string, string | null>, template: { layout: LayoutItem[]; page_size: string; orientation: string; background_path: string | null; signatory_ids: string[]; cert_type: string },
  vars: Record<string, string>, verifyToken: string) {
  const db = createAdminClient();
  const { data: sigs } = template.signatory_ids?.length ? await db.from('certificate_signatories').select('name, designation, signature_path, display_order').in('id', template.signatory_ids).order('display_order') : { data: [] };
  const bodyLine = (BODY[template.cert_type] ?? 'has participated in').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
  return renderCertificate({
    layout: template.layout, vars: { ...vars, body_line: bodyLine }, verifyUrl: siteUrl(`/c/${conference.slug}/verify?q=${verifyToken}`),
    pageSize: template.page_size as 'A4', orientation: template.orientation as 'landscape', background: template.background_path,
    logo: conference.institution_logo_url, signatories: sigs ?? [], primary: conference.primary_color, accent: conference.accent_color,
  });
}

export function certVars(conference: Record<string, string | null>, type: string, r: Recipient, paper?: { paper_code: string | null; title: string } | null, authors?: string) {
  return {
    participant_name: r.name, institution: r.institution ?? '', registration_id: r.extra?.registration_id ?? '', paper_id: paper?.paper_code ?? '',
    paper_title: paper?.title ?? '', author_names: authors ?? '', conference_title: conference.title ?? '', conference_acronym: conference.acronym ?? '',
    conference_dates: formatRange(conference.start_date, conference.end_date), certificate_category: humanize(type),
    certificate_category_upper: humanize(type).toUpperCase(), attendance_status: r.extra?.attendance_status ?? 'Verified',
    institution_name: conference.institution_name ?? 'Dayananda Sagar University', institution_tagline: conference.institution_tagline ?? 'AI First University',
    issue_date: formatDate(new Date()), signatory_name: '', signatory_designation: '', ...r.extra,
  };
}

/** Issue one certificate: RPC (admin session) → PDF → storage → row update. */
export async function issueOne(userClient: SupabaseClient, conference: Record<string, string | null>, template: Record<string, unknown>, r: Recipient, replaces?: string | null) {
  const type = template.cert_type as CertType;
  let paper: { paper_code: string | null; title: string } | null = null; let authors = '';
  if (r.paperId) {
    const { data } = await userClient.from('papers').select('paper_code, title, paper_authors(full_name, author_order)').eq('id', r.paperId).single();
    if (data) { paper = data; authors = [...(data.paper_authors ?? [])].sort((a, b) => a.author_order - b.author_order).map((a) => a.full_name).join(', '); }
  }
  const { data: cert, error } = await userClient.rpc('issue_certificate', { p_conf: conference.id, p_type: type, p_template: template.id, p_name: r.name,
    p_institution: r.institution ?? null, p_user: r.userId ?? null, p_registration: r.registrationId ?? null, p_paper: r.paperId ?? null, p_data: r.extra ?? {}, p_replaces: replaces ?? null });
  if (error) throw new Error(error.message);
  const vars = { ...certVars(conference, type, r, paper, authors), certificate_serial: cert.serial_number };
  const bytes = await buildPdf(conference, template as never, vars, cert.verification_token);
  const path = `${conference.id}/${cert.id}.pdf`;
  const db = createAdminClient();
  const up = await db.storage.from('certificates').upload(path, bytes, { contentType: 'application/pdf', upsert: true });
  if (up.error) throw new Error(up.error.message);
  await db.from('certificates').update({ pdf_path: path, data: { ...(r.extra ?? {}), vars } }).eq('id', cert.id);
  return { ...cert, pdf_path: path } as { id: string; serial_number: string; verification_token: string; pdf_path: string };
}
