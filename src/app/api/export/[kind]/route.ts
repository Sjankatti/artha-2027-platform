import { NextResponse, type NextRequest } from 'next/server';
import { staffCheck } from '@/lib/auth';
import { toCsv, toXlsx, type Rows } from '@/lib/export';
import { letterResponse } from '@/lib/letters';

export const maxDuration = 120;
const ACCEPTED = ['accepted', 'conditionally_accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_verification', 'publication_ready', 'published'];
const one = <T,>(v: T | T[] | null | undefined): T | undefined => (Array.isArray(v) ? v[0] : v ?? undefined);

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const conferenceId = req.nextUrl.searchParams.get('conference') ?? '';
  const format = req.nextUrl.searchParams.get('format') ?? 'csv';
  const auth = await staffCheck(conferenceId, !['papers', 'accepted', 'publication', 'summary'].includes(kind));
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const db = auth.supabase;
  let rows: Rows = [];
  switch (kind) {
    case 'registrations': {
      const { data } = await db.from('registrations').select('registration_code, full_name, email, mobile, gender, institution, department, designation, country, state, city, participant_type, attendance_mode, fee_amount, currency, status, payment_status, gst_number, attendance_confirmed, created_at, registration_categories(name)').eq('conference_id', conferenceId).order('created_at');
      rows = (data ?? []).map(({ registration_categories: c, ...r }) => ({ ...r, category: one(c as unknown as { name: string } | null)?.name })); break;
    }
    case 'papers': case 'accepted': {
      let q = db.from('papers').select('paper_code, title, abstract, keywords, paper_type, status, submitted_at, decided_at, conference_tracks(title), paper_authors(full_name, email, author_order, is_corresponding, paper_affiliations(institution, country))').eq('conference_id', conferenceId).neq('status', 'draft').order('paper_code');
      if (kind === 'accepted') q = q.in('status', ACCEPTED);
      const { data } = await q;
      rows = (data ?? []).map((p) => { const a = [...p.paper_authors].sort((x, y) => x.author_order - y.author_order);
        return { paper_id: p.paper_code, title: p.title, track: one(p.conference_tracks as unknown as { title: string } | null)?.title, type: p.paper_type, status: p.status,
          authors: a.map((x) => x.full_name).join('; '), corresponding_email: a.find((x) => x.is_corresponding)?.email,
          affiliations: a.map((x) => x.paper_affiliations.map((f: { institution: string }) => f.institution).join('/')).join('; '),
          countries: [...new Set(a.flatMap((x) => x.paper_affiliations.map((f: { country: string | null }) => f.country).filter(Boolean)))].join('; '),
          keywords: p.keywords, submitted_at: p.submitted_at, decided_at: p.decided_at, abstract: p.abstract }; }); break;
    }
    case 'reviews': {
      const { data } = await db.from('paper_reviews').select('overall_score, recommendation, scores, comments_to_author, confidential_comments, used_ai_assistance, submitted_at, papers(paper_code, title), profiles(full_name, email)').eq('conference_id', conferenceId).eq('is_submitted', true);
      rows = (data ?? []).map((r) => ({ paper_id: one(r.papers as unknown as { paper_code: string } | null)?.paper_code, title: one(r.papers as unknown as { title: string } | null)?.title, reviewer: one(r.profiles as unknown as { full_name: string } | null)?.full_name,
        recommendation: r.recommendation, overall: r.overall_score, ...Object.fromEntries(Object.entries(r.scores ?? {}).map(([k, v]) => [`score_${k}`, v])),
        ai_assisted: r.used_ai_assistance, comments_to_author: r.comments_to_author, confidential: r.confidential_comments, submitted_at: r.submitted_at })); break;
    }
    case 'attendance': {
      const { data } = await db.from('attendance_records').select('marked_at, method, is_present, registrations(registration_code, full_name, email, institution), conference_sessions(title)').eq('conference_id', conferenceId).order('marked_at');
      rows = (data ?? []).map((a) => { const r = one(a.registrations as unknown as { registration_code: string; full_name: string; email: string; institution: string } | null);
        return { registration_id: r?.registration_code, name: r?.full_name, email: r?.email, institution: r?.institution, session: one(a.conference_sessions as unknown as { title: string } | null)?.title ?? 'Conference', present: a.is_present, method: a.method, marked_at: a.marked_at }; }); break;
    }
    case 'payments': {
      const { data } = await db.from('registration_payments').select('amount, currency, method, reference_number, status, verified_at, created_at, registrations(registration_code, full_name, gst_number)').eq('conference_id', conferenceId).order('created_at');
      rows = (data ?? []).map(({ registrations: r, ...p }) => ({ registration_id: one(r as unknown as { registration_code: string } | null)?.registration_code, name: one(r as unknown as { full_name: string } | null)?.full_name, gstin: one(r as unknown as { gst_number: string } | null)?.gst_number, ...p })); break;
    }
    case 'certificates': {
      const { data } = await db.from('certificates').select('serial_number, cert_type, recipient_name, recipient_institution, status, issued_at, emailed_at, papers(paper_code)').eq('conference_id', conferenceId).order('serial_number');
      rows = (data ?? []).map(({ papers: p, ...c }) => ({ ...c, paper_id: one(p as unknown as { paper_code: string } | null)?.paper_code })); break;
    }
    case 'publication': {
      const { data } = await db.from('published_papers').select('publication_identifier, doi, title, authors_display, abstract, keywords, page_start, page_end, published_on, papers(paper_code)').eq('conference_id', conferenceId).order('page_start');
      rows = (data ?? []).map(({ papers: p, ...x }) => ({ paper_id: one(p as unknown as { paper_code: string } | null)?.paper_code, ...x })); break;
    }
    case 'agenda': {
      const { data } = await db.from('conference_sessions').select('title, session_type, starts_at, ends_at, chair_name, conference_rooms(name), session_papers(slot_order, papers(paper_code, title))').eq('conference_id', conferenceId).order('starts_at');
      rows = (data ?? []).flatMap((s) => { const base = { session: s.title, type: s.session_type, starts_at: s.starts_at, ends_at: s.ends_at, room: one(s.conference_rooms as unknown as { name: string } | null)?.name, chair: s.chair_name };
        return s.session_papers.length ? s.session_papers.map((sp: { slot_order: number; papers: unknown }) => ({ ...base, slot: sp.slot_order, paper_id: one(sp.papers as unknown as { paper_code: string } | null)?.paper_code, paper_title: one(sp.papers as unknown as { title: string } | null)?.title })) : [base]; }); break;
    }
    case 'summary': {
      const [{ data: conf }, { data: s }] = await Promise.all([db.from('conferences').select('*').eq('id', conferenceId).single(), db.rpc('conference_stats', { conf: conferenceId })]);
      const st = (s ?? {}) as Record<string, unknown>;
      return letterResponse(conf, `${conf.acronym}-summary.pdf`, { heading: 'CONFERENCE SUMMARY REPORT', reference: conf.acronym,
        paragraphs: [`Status snapshot generated by the conference management system.`],
        table: Object.entries({ Registrations: st.registrations, Authors: st.authors, 'Papers submitted': st.papers, 'Under review': st.under_review, Accepted: st.accepted, Rejected: st.rejected,
          'Revision pending': st.revision_pending, 'Camera-ready pending': st.camera_ready_pending, Published: st.published, 'Payments received (INR)': st.payments_received,
          'Payments pending': st.payments_pending, 'Certificates issued': st.certificates, 'Review completion %': st.review_completion, 'Attendance': st.attendance,
          'Submissions by track': ((st.by_track ?? []) as { track: string; count: number }[]).map((t) => `${t.track}: ${t.count}`).join('; ') }).map(([k, v]) => [k, String(v ?? 0)]) });
    }
    default: return NextResponse.json({ error: 'Unknown export' }, { status: 404 });
  }
  const name = `${kind}-${new Date().toISOString().slice(0, 10)}`;
  if (format === 'xlsx') return new NextResponse(new Uint8Array(await toXlsx(rows, kind)), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${name}.xlsx"` } });
  return new NextResponse(toCsv(rows), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}.csv"` } });
}
