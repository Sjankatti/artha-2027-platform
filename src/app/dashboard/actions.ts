'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import type { ActionResult } from '@/components/form-message';

const str = (fd: FormData, k: string) => { const v = fd.get(k); return v == null || v === '' ? null : String(v).trim(); };
const list = (s: string | null) => (s ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

export async function updateProfile(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const fields = ['full_name', 'salutation', 'phone', 'gender', 'institution', 'department', 'designation', 'country', 'state', 'city', 'orcid', 'bio', 'photo_url'];
  const patch: Record<string, unknown> = Object.fromEntries(fields.map((f) => [f, str(fd, f)]));
  patch.research_interests = list(str(fd, 'research_interests'));
  if (patch.orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(String(patch.orcid))) return { error: 'ORCID must look like 0000-0000-0000-0000' };
  const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
  if (error) return { error: error.message };
  revalidatePath('/dashboard');
  return { ok: true, message: 'Profile saved.' };
}

const RegSchema = z.object({
  conference_id: z.uuid(), category_id: z.uuid(), participant_type: z.enum(['author', 'attendee', 'student', 'faculty', 'invited_speaker', 'industry']),
  full_name: z.string().min(2), email: z.email(), mobile: z.string().max(20).optional(), institution: z.string().optional(),
  department: z.string().optional(), designation: z.string().optional(), country: z.string().optional(), state: z.string().optional(),
  city: z.string().optional(), attendance_mode: z.enum(['in_person', 'online', 'hybrid']), gender: z.string().optional(),
  gst_number: z.string().optional(), invoice_name: z.string().optional(), invoice_address: z.string().optional(),
});

export async function createRegistration(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)]));
  const parsed = RegSchema.safeParse(raw);
  if (!parsed.success) return { error: `${parsed.error.issues[0].path.join('.')}: ${parsed.error.issues[0].message}` };
  const paperCodes = list(str(fd, 'paper_codes'));
  let paper_ids: string[] = [];
  if (paperCodes.length) {
    const { data } = await supabase.from('papers').select('id, paper_code').in('paper_code', paperCodes);
    if ((data ?? []).length !== paperCodes.length) return { error: 'One or more Paper IDs were not found among your papers.' };
    paper_ids = data!.map((p) => p.id);
  }
  // fee_amount is recomputed by a database trigger from the category; the value here is ignored.
  const { data: reg, error } = await supabase.from('registrations').insert({ ...parsed.data, user_id: user.id, paper_ids, fee_amount: 0 }).select('id, registration_code, fee_amount, conference_id').single();
  if (error) return { error: error.code === '23505' ? 'You are already registered for this conference.' : error.message };
  const workshops = fd.getAll('workshops').map(String);
  if (workshops.length) await supabase.from('workshop_registrations').insert(workshops.map((w) => ({ workshop_id: w, registration_id: reg.id, conference_id: reg.conference_id })));
  revalidatePath('/dashboard');
  return { ok: true, message: `Registered. Your registration ID is ${reg.registration_code}. Complete payment below.` };
}

export async function submitManualPayment(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const registration_id = String(fd.get('registration_id'));
  const { data: reg } = await supabase.from('registrations').select('id, conference_id, fee_amount, currency').eq('id', registration_id).single();
  if (!reg) return { error: 'Registration not found' };
  const { error } = await supabase.from('registration_payments').insert({
    conference_id: reg.conference_id, registration_id, amount: reg.fee_amount, currency: reg.currency,
    method: String(fd.get('method') ?? 'bank_transfer'), reference_number: str(fd, 'reference_number'), proof_path: str(fd, 'proof_path'), status: 'submitted',
  });
  if (error) return { error: error.message };
  revalidatePath('/dashboard/register');
  return { ok: true, message: 'Payment details submitted. The organizers will verify and confirm your registration.' };
}

export async function cancelRegistration(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from('registrations').update({ status: fd.get('refund') ? 'refund_requested' : 'cancelled', cancellation_reason: str(fd, 'reason') }).eq('id', String(fd.get('registration_id')));
  revalidatePath('/dashboard');
}

// -------------------- Papers --------------------
type AuthorIn = { full_name: string; email: string; orcid?: string; country?: string; institution?: string; department?: string; is_corresponding?: boolean; is_presenting?: boolean };
const AuthorSchema = z.array(z.object({
  full_name: z.string().min(2), email: z.email(), orcid: z.string().optional(), country: z.string().optional(),
  institution: z.string().min(2, 'Each author needs an institution'), department: z.string().optional(),
  is_corresponding: z.boolean().optional(), is_presenting: z.boolean().optional(),
})).min(1).max(20).refine((a) => a.filter((x) => x.is_corresponding).length === 1, 'Mark exactly one corresponding author');

async function writeAuthors(supabase: Awaited<ReturnType<typeof requireUser>>['supabase'], paperId: string, conferenceId: string, authors: AuthorIn[]) {
  await supabase.from('paper_authors').delete().eq('paper_id', paperId);
  for (const [i, a] of authors.entries()) {
    const { data: row, error } = await supabase.from('paper_authors').insert({
      paper_id: paperId, conference_id: conferenceId, author_order: i + 1, full_name: a.full_name, email: a.email.toLowerCase(),
      orcid: a.orcid || null, country: a.country || null, is_corresponding: !!a.is_corresponding, is_presenting: !!a.is_presenting,
    }).select('id').single();
    if (error) throw new Error(error.message);
    for (const inst of (a.institution ?? '').split('|').map((s) => s.trim()).filter(Boolean)) {
      await supabase.from('paper_affiliations').insert({ author_id: row.id, paper_id: paperId, institution: inst, department: a.department || null, country: a.country || null });
    }
  }
}

const PaperSchema = z.object({
  title: z.string().min(5).max(300), abstract: z.string().min(50, 'Abstract should be at least 50 characters').max(5000),
  track_id: z.uuid(), paper_type: z.string().min(2), funding_details: z.string().optional(), coi_declaration: z.string().optional(),
});

export async function createPaperDraft(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  const conference_id = String(fd.get('conference_id'));
  const parsed = PaperSchema.safeParse(Object.fromEntries([...fd.entries()].filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let authors: AuthorIn[];
  try { authors = AuthorSchema.parse(JSON.parse(String(fd.get('authors') ?? '[]'))); } catch (e) { return { error: e instanceof z.ZodError ? e.issues[0].message : 'Invalid author list' }; }
  const keywords = list(str(fd, 'keywords'));
  if (keywords.length < 3) return { error: 'Provide at least 3 keywords' };
  const { data: paper, error } = await supabase.from('papers').insert({
    ...parsed.data, conference_id, submitter_id: user.id, keywords,
    originality_declared: fd.get('originality_declared') === 'on', copyright_declared: fd.get('copyright_declared') === 'on',
  }).select('id').single();
  if (error) return { error: error.message };
  try { await writeAuthors(supabase, paper.id, conference_id, authors); } catch (e) { return { error: (e as Error).message }; }
  await supabase.rpc('create_paper_version', { p_paper: paper.id, p_kind: 'submission' });
  redirect(`/dashboard/papers/${paper.id}?created=1`);
}

export async function updatePaper(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const id = String(fd.get('paper_id'));
  const parsed = PaperSchema.safeParse(Object.fromEntries([...fd.entries()].filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)])));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let authors: AuthorIn[];
  try { authors = AuthorSchema.parse(JSON.parse(String(fd.get('authors') ?? '[]'))); } catch (e) { return { error: e instanceof z.ZodError ? e.issues[0].message : 'Invalid author list' }; }
  const { data: p, error } = await supabase.from('papers').update({ ...parsed.data, keywords: list(str(fd, 'keywords')),
    originality_declared: fd.get('originality_declared') === 'on', copyright_declared: fd.get('copyright_declared') === 'on' }).eq('id', id).select('conference_id').single();
  if (error) return { error: error.message };
  try { await writeAuthors(supabase, id, p.conference_id, authors); } catch (e) { return { error: (e as Error).message }; }
  revalidatePath(`/dashboard/papers/${id}`);
  return { ok: true, message: 'Paper details saved.' };
}

/** Records a file already uploaded by the browser into Storage. Path is validated against the paper. */
export async function registerPaperFile(input: { paperId: string; bucket: string; path: string; role: string; name: string; mime: string; size: number }) {
  const { supabase, user } = await requireUser();
  const { data: paper } = await supabase.from('papers').select('id, conference_id, current_version').eq('id', input.paperId).single();
  if (!paper) return { error: 'Paper not found' };
  const allowedBuckets = ['manuscript-submissions', 'revised-manuscripts', 'camera-ready-files', 'copyright-forms'];
  if (!allowedBuckets.includes(input.bucket) || !input.path.startsWith(`${paper.conference_id}/${paper.id}/`)) return { error: 'Invalid storage path' };
  const { data: settings } = await supabase.from('conference_settings').select('allowed_file_types, max_file_size_mb, allow_latex_zip').eq('conference_id', paper.conference_id).single();
  const ext = input.name.split('.').pop()?.toLowerCase() ?? '';
  const allowed = new Set([...(settings?.allowed_file_types ?? ['pdf', 'docx']), ...(settings?.allow_latex_zip ? ['zip'] : []), 'png', 'jpg', 'jpeg', 'csv', 'xlsx']);
  if (input.role === 'manuscript' && ext !== 'pdf') return { error: 'The review manuscript must be a PDF' };
  if (!allowed.has(ext)) return { error: `File type .${ext} is not allowed` };
  if (input.size > (settings?.max_file_size_mb ?? 20) * 1024 * 1024) return { error: 'File too large' };
  const { data: version } = await supabase.from('paper_versions').select('id').eq('paper_id', paper.id).eq('version_number', paper.current_version).maybeSingle();
  const { error } = await supabase.from('paper_files').insert({ paper_id: paper.id, conference_id: paper.conference_id, version_id: version?.id ?? null,
    file_role: input.role, bucket: input.bucket, storage_path: input.path, original_name: input.name, mime_type: input.mime, size_bytes: input.size, uploaded_by: user.id });
  if (error) return { error: error.message };
  if (input.role === 'copyright') await supabase.from('copyright_forms').insert({ conference_id: paper.conference_id, paper_id: paper.id, storage_path: `${input.bucket}:${input.path}` });
  revalidatePath(`/dashboard/papers/${paper.id}`);
  return { ok: true };
}

export async function submitPaper(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc('submit_paper', { p_paper: String(fd.get('paper_id')) });
  if (error) return { error: error.message };
  revalidatePath('/dashboard');
  return { ok: true, message: `Submitted successfully. Paper ID: ${data.paper_code}. A confirmation email is on its way.` };
}

export async function startRevision(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const id = String(fd.get('paper_id'));
  const { error } = await supabase.rpc('create_paper_version', { p_paper: id, p_kind: 'revision', p_response: str(fd, 'response') });
  if (error) return { error: error.message };
  revalidatePath(`/dashboard/papers/${id}`);
  return { ok: true, message: 'Revision version created. Upload the revised PDF, then click Submit.' };
}

export async function withdrawPaper(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.rpc('withdraw_paper', { p_paper: String(fd.get('paper_id')), p_reason: str(fd, 'reason') ?? 'Withdrawn by author' });
  revalidatePath('/dashboard');
}

export async function submitCameraReady(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const id = String(fd.get('paper_id'));
  let authors: AuthorIn[];
  try { authors = AuthorSchema.parse(JSON.parse(String(fd.get('authors') ?? '[]'))); } catch (e) { return { error: e instanceof z.ZodError ? e.issues[0].message : 'Invalid author list' }; }
  const { error } = await supabase.rpc('submit_camera_ready', { p_paper: id, p_title: str(fd, 'title'), p_abstract: str(fd, 'abstract'),
    p_keywords: list(str(fd, 'keywords')), p_authors: authors, p_funding: str(fd, 'funding'), p_consent: fd.get('consent') === 'on' });
  if (error) return { error: error.message };
  revalidatePath(`/dashboard/papers/${id}`);
  return { ok: true, message: 'Camera-ready submission received. The publication team will verify it.' };
}

export async function confirmAttendance(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from('registrations').update({ attendance_confirmed: true }).eq('id', String(fd.get('registration_id')));
  revalidatePath('/dashboard/register');
}
