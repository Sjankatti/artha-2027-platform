'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireConferenceStaff, requireUser, isSuperAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { ENTITIES, type FieldDef } from '@/lib/crud-config';
import { processQueue } from '@/lib/email';
import { chunkText } from '@/lib/utils';
import { parseCsv } from '@/lib/export';
import type { ActionResult } from '@/components/form-message';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return v == null || v === '' ? null : String(v).trim(); };

function coerce(f: FieldDef, fd: FormData): unknown {
  const v = fd.get(f.name);
  switch (f.type) {
    case 'boolean': return v === 'on' || v === 'true';
    case 'number': return v === '' || v == null ? null : Number(v);
    case 'tags': return String(v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    case 'datetime': return v ? new Date(`${v}:00+05:30`).toISOString() : null; // inputs are IST
    case 'date': return v || null;
    default: return v === '' || v == null ? null : String(v);
  }
}

async function revalidateConference(conferenceId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from('conferences').select('slug').eq('id', conferenceId).single();
  if (data) revalidatePath(`/c/${data.slug}`, 'layout');
  revalidatePath(`/admin/c/${conferenceId}`, 'layout');
}

async function logActivity(conferenceId: string, action: string, target_type: string, target_id: string | null, details?: unknown) {
  const { supabase, user } = await requireUser();
  await supabase.from('admin_activity_logs').insert({ conference_id: conferenceId, actor_id: user.id, action, target_type, target_id, details });
}

// ------------------------------------------------------------------ generic CRUD
export async function saveEntity(entityKey: string, conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const def = ENTITIES[entityKey];
  if (!def) return { error: 'Unknown entity' };
  const { supabase, user } = await requireConferenceStaff(conferenceId, entityKey !== 'pages');
  const row: Record<string, unknown> = { conference_id: conferenceId };
  for (const f of def.fields) {
    const val = coerce(f, fd);
    if (f.required && (val === null || val === '')) return { error: `${f.label} is required` };
    row[f.name] = val;
  }
  if (entityKey === 'pages') {
    row.ai_generated = fd.get('ai_generated') === 'true';
    if (row.status === 'published') { row.approved_by = user.id; row.approved_at = new Date().toISOString(); }
  }
  if (entityKey === 'announcements' && row.status === 'published' && !row.published_at) row.published_at = new Date().toISOString();
  const id = s(fd, 'id');
  const q = id ? supabase.from(def.table).update(row).eq('id', id).eq('conference_id', conferenceId) : supabase.from(def.table).insert(row);
  const { error } = await q;
  if (error) return { error: error.code === '23505' ? 'An entry with this key already exists.' : error.message };
  if (entityKey === 'knowledge') await reindexKnowledge(conferenceId);
  await logActivity(conferenceId, id ? 'update' : 'create', def.table, id);
  await revalidateConference(conferenceId);
  return { ok: true, message: `${def.singular[0].toUpperCase()}${def.singular.slice(1)} saved.` };
}

export async function deleteEntity(entityKey: string, conferenceId: string, id: string) {
  const def = ENTITIES[entityKey];
  if (!def) return { error: 'Unknown entity' };
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const { error } = await supabase.from(def.table).delete().eq('id', id).eq('conference_id', conferenceId);
  if (error) return { error: error.message };
  await logActivity(conferenceId, 'delete', def.table, id);
  await revalidateConference(conferenceId);
  return { ok: true };
}

// ------------------------------------------------------------------ conference & settings
export async function updateConference(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const keys = ['title', 'acronym', 'subtitle', 'theme', 'description', 'start_date', 'end_date', 'venue_name', 'venue_address', 'map_embed_url',
    'online_meeting_url', 'logo_url', 'banner_url', 'institution_name', 'institution_tagline', 'institution_logo_url', 'primary_color', 'accent_color', 'status'];
  const patch = Object.fromEntries(keys.map((k) => [k, s(fd, k)]));
  patch.is_public = fd.get('is_public') === 'on' ? 'true' : 'false';
  if (patch.map_embed_url && !/^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/.test(String(patch.map_embed_url))) return { error: 'Map URL must be a Google Maps embed URL (https://www.google.com/maps/embed?...)' };
  const { error } = await supabase.from('conferences').update({ ...patch, is_public: patch.is_public === 'true' }).eq('id', conferenceId);
  if (error) return { error: error.message };
  await revalidateConference(conferenceId);
  return { ok: true, message: 'Conference updated. The public website reflects changes immediately.' };
}

export async function updateSettings(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const { data: cur } = await supabase.from('conference_settings').select('extra, review_criteria').eq('conference_id', conferenceId).maybeSingle();
  let criteria = cur?.review_criteria;
  try { if (s(fd, 'review_criteria')) criteria = JSON.parse(String(fd.get('review_criteria'))); } catch { return { error: 'Review criteria must be valid JSON' }; }
  let social = {};
  try { social = JSON.parse(s(fd, 'social_links') ?? '{}'); } catch { return { error: 'Social links must be valid JSON' }; }
  const { error } = await supabase.from('conference_settings').upsert({
    conference_id: conferenceId,
    submission_open: fd.get('submission_open') === 'on', registration_open: fd.get('registration_open') === 'on',
    allowed_file_types: (s(fd, 'allowed_file_types') ?? 'pdf,docx').split(',').map((x) => x.trim().toLowerCase()),
    max_file_size_mb: Number(s(fd, 'max_file_size_mb') ?? 20), allow_latex_zip: fd.get('allow_latex_zip') === 'on',
    reviewers_per_paper: Number(s(fd, 'reviewers_per_paper') ?? 2), blind_review: fd.get('blind_review') === 'on',
    review_criteria: criteria, currency: s(fd, 'currency') ?? 'INR', gst_number: s(fd, 'gst_number'),
    email_from_name: s(fd, 'email_from_name'), email_from_address: s(fd, 'email_from_address'),
    chatbot_enabled: fd.get('chatbot_enabled') === 'on', social_links: social,
    extra: { ...(cur?.extra as object ?? {}), publish_accepted_list: fd.get('publish_accepted_list') === 'on' },
  });
  if (error) return { error: error.message };
  await revalidateConference(conferenceId);
  return { ok: true, message: 'Settings saved.' };
}

export async function createConference(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser('/admin');
  if (!(await isSuperAdmin(user.id))) return { error: 'Super admin only' };
  const parsed = z.object({ title: z.string().min(5), acronym: z.string().min(2), slug: z.string().regex(/^[a-z0-9-]+$/), paper_code_prefix: z.string().regex(/^[A-Z0-9]+$/) })
    .safeParse({ title: s(fd, 'title'), acronym: s(fd, 'acronym'), slug: s(fd, 'slug'), paper_code_prefix: s(fd, 'paper_code_prefix') });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase.from('conferences').insert({ ...parsed.data, created_by: user.id }).select('id').single();
  if (error) return { error: error.message };
  await supabase.from('conference_settings').insert({ conference_id: data.id });
  // Clone templates/rules/categories from a source conference if requested
  const source = s(fd, 'clone_from');
  if (source) {
    for (const t of ['email_templates', 'certificate_eligibility_rules', 'certificate_templates', 'registration_categories', 'conference_committees']) {
      const { data: rows } = await supabase.from(t).select('*').eq('conference_id', source);
      if (rows?.length) await supabase.from(t).insert(rows.map(({ id: _id, created_at: _c, updated_at: _u, ...r }) => ({ ...r, conference_id: data.id })));
    }
  }
  redirect(`/admin/c/${data.id}/settings`);
}

export async function grantRole(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireConferenceStaff(conferenceId, true);
  const email = String(fd.get('email') ?? '').trim().toLowerCase();
  const role = String(fd.get('role'));
  if (!['conference_admin', 'editor', 'reviewer'].includes(role)) return { error: 'Invalid role' };
  const { data: profile } = await createAdminClient().from('profiles').select('id').eq('email', email).maybeSingle();
  let userId = profile?.id;
  if (!userId) {
    const { data, error } = await createAdminClient().auth.admin.inviteUserByEmail(email);
    if (error) return { error: `Could not invite: ${error.message}` };
    userId = data.user.id;
  }
  const { error } = await supabase.from('user_roles').insert({ user_id: userId, conference_id: conferenceId, role, granted_by: user.id });
  if (error && error.code !== '23505') return { error: error.message };
  if (role === 'reviewer') {
    await supabase.from('reviewer_profiles').upsert({ conference_id: conferenceId, user_id: userId }, { onConflict: 'conference_id,user_id' });
    const kw = (s(fd, 'keywords') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    if (kw.length) {
      const { data: rp } = await supabase.from('reviewer_profiles').select('id').eq('conference_id', conferenceId).eq('user_id', userId).single();
      if (rp) await supabase.from('reviewer_expertise').insert(kw.map((k) => ({ reviewer_profile_id: rp.id, conference_id: conferenceId, keyword: k })));
    }
  }
  if (role === 'conference_admin') await supabase.from('conference_admins').upsert({ conference_id: conferenceId, user_id: userId }, { onConflict: 'conference_id,user_id' });
  await logActivity(conferenceId, 'grant_role', 'user', userId, { role, email });
  revalidatePath(`/admin/c/${conferenceId}/users`);
  return { ok: true, message: `${role.replace('_', ' ')} role granted to ${email}${profile ? '' : ' (invitation email sent)'}.` };
}

export async function revokeRole(conferenceId: string, roleId: string) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('user_roles').delete().eq('id', roleId).eq('conference_id', conferenceId);
  revalidatePath(`/admin/c/${conferenceId}/users`);
}

// ------------------------------------------------------------------ registrations & payments
export async function verifyPayment(conferenceId: string, paymentId: string, approve: boolean) {
  const { supabase, user } = await requireConferenceStaff(conferenceId, true);
  const { data: p } = await supabase.from('registration_payments').update({ status: approve ? 'verified' : 'failed', verified_by: user.id, verified_at: new Date().toISOString() })
    .eq('id', paymentId).eq('conference_id', conferenceId).select('registration_id').single();
  if (p) {
    const { data: reg } = await supabase.from('registrations').update(approve ? { payment_status: 'verified', status: 'confirmed' } : { payment_status: 'failed' })
      .eq('id', p.registration_id).select('email, full_name, registration_code, status').single();
    if (approve && reg) await supabase.from('notification_queue').insert({ conference_id: conferenceId, template_key: 'payment_confirmation', to_email: reg.email, to_name: reg.full_name,
      subject: 'Payment verified', body_html: '', variables: { participant_name: reg.full_name, registration_id: reg.registration_code, registration_status: reg.status } });
  }
  await logActivity(conferenceId, approve ? 'payment_verified' : 'payment_rejected', 'payment', paymentId);
  revalidatePath(`/admin/c/${conferenceId}/registrations`);
}

export async function setRegistrationStatus(conferenceId: string, registrationId: string, status: string, paymentStatus?: string) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('registrations').update({ status, ...(paymentStatus ? { payment_status: paymentStatus } : {}) }).eq('id', registrationId).eq('conference_id', conferenceId);
  await logActivity(conferenceId, 'registration_status', 'registration', registrationId, { status, paymentStatus });
  revalidatePath(`/admin/c/${conferenceId}/registrations`);
}

/** Bulk registration import (CSV: email, full_name, category, institution, country, participant_type). Creates/invites accounts as needed. */
export async function importRegistrations(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const file = fd.get('file') as File | null;
  if (!file || file.size === 0) return { error: 'Choose a CSV file' };
  if (file.size > 2_000_000) return { error: 'CSV too large (max 2 MB)' };
  const rows = parseCsv(await file.text());
  const { data: cats } = await supabase.from('registration_categories').select('id, name, fee_amount, currency').eq('conference_id', conferenceId);
  const admin = createAdminClient(); let ok = 0; const errors: string[] = [];
  for (const [i, r] of rows.entries()) {
    const cat = cats?.find((c) => c.name.toLowerCase() === (r.category ?? '').toLowerCase());
    if (!r.email || !r.full_name || !cat) { errors.push(`Row ${i + 2}: missing email/name or unknown category`); continue; }
    let { data: prof } = await admin.from('profiles').select('id').eq('email', r.email.toLowerCase()).maybeSingle();
    if (!prof) { const { data, error } = await admin.auth.admin.inviteUserByEmail(r.email); if (error) { errors.push(`Row ${i + 2}: ${error.message}`); continue; } prof = { id: data.user.id }; }
    const { error } = await supabase.from('registrations').insert({ conference_id: conferenceId, user_id: prof.id, category_id: cat.id, full_name: r.full_name, email: r.email,
      institution: r.institution || null, country: r.country || null, participant_type: ['author', 'attendee', 'student', 'faculty', 'industry'].includes(r.participant_type) ? r.participant_type : 'attendee',
      fee_amount: cat.fee_amount, currency: cat.currency, status: 'pending_payment' });
    if (error) errors.push(`Row ${i + 2}: ${error.code === '23505' ? 'already registered' : error.message}`); else ok++;
  }
  revalidatePath(`/admin/c/${conferenceId}/registrations`);
  return errors.length ? { error: `Imported ${ok}. ${errors.length} problem(s): ${errors.slice(0, 5).join('; ')}` } : { ok: true, message: `Imported ${ok} registrations.` };
}

// ------------------------------------------------------------------ papers & review
export async function assignReviewer(conferenceId: string, paperId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const due = s(fd, 'due_at');
  const { error } = await supabase.rpc('assign_reviewer', { p_paper: paperId, p_reviewer: String(fd.get('reviewer_id')),
    p_due: due ? new Date(`${due}T23:59:00+05:30`).toISOString() : null, p_round: Number(s(fd, 'round') ?? 1), p_ai: fd.get('ai') === 'true' });
  if (error) return { error: error.message };
  processQueue(10).catch(() => {});
  revalidatePath(`/admin/c/${conferenceId}/papers/${paperId}`);
  return { ok: true, message: 'Reviewer assigned and invitation queued.' };
}

export async function removeAssignment(conferenceId: string, paperId: string, assignmentId: string) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('paper_reviewer_assignments').update({ status: 'withdrawn' }).eq('id', assignmentId).eq('conference_id', conferenceId);
  revalidatePath(`/admin/c/${conferenceId}/papers/${paperId}`);
}

export async function decidePaper(conferenceId: string, paperId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const { error } = await supabase.rpc('decide_paper', { p_paper: paperId, p_decision: String(fd.get('decision')),
    p_justification: s(fd, 'justification'), p_release_reviews: fd.get('release') === 'on' });
  if (error) return { error: error.message.includes('check constraint') ? 'Overriding the reviewers requires a justification (min. 10 characters).' : error.message };
  processQueue(10).catch(() => {});
  revalidatePath(`/admin/c/${conferenceId}/papers/${paperId}`);
  return { ok: true, message: 'Decision recorded, audit-logged and the author notified.' };
}

export async function setPaperStatus(conferenceId: string, paperId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId);
  const { error } = await supabase.rpc('set_paper_status', { p_paper: paperId, p_status: String(fd.get('status')), p_note: s(fd, 'note') });
  if (error) return { error: error.message };
  revalidatePath(`/admin/c/${conferenceId}/papers/${paperId}`);
  return { ok: true, message: 'Status updated.' };
}

export async function toggleReviewsReleased(conferenceId: string, paperId: string, release: boolean) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('papers').update({ reviews_released: release }).eq('id', paperId);
  revalidatePath(`/admin/c/${conferenceId}/papers/${paperId}`);
}

// ------------------------------------------------------------------ publication
export async function saveProceedings(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId);
  const row = { conference_id: conferenceId, title: s(fd, 'title') ?? 'Proceedings', publisher: s(fd, 'publisher'), isbn: s(fd, 'isbn'), issn: s(fd, 'issn'),
    doi_prefix: s(fd, 'doi_prefix'), publication_year: Number(s(fd, 'publication_year')) || null, publication_date: s(fd, 'publication_date'),
    indexing_statement: s(fd, 'indexing_statement'), full_pdf_path: s(fd, 'full_pdf_path'), is_published: fd.get('is_published') === 'on' };
  const id = s(fd, 'id');
  const { error } = id ? await supabase.from('proceedings').update(row).eq('id', id) : await supabase.from('proceedings').insert(row);
  if (error) return { error: error.message };
  const volume = s(fd, 'volume');
  if (volume && !id) {
    const { data: p } = await supabase.from('proceedings').select('id').eq('conference_id', conferenceId).order('created_at', { ascending: false }).limit(1).single();
    if (p) await supabase.from('publication_volumes').insert({ proceedings_id: p.id, conference_id: conferenceId, volume, issue: s(fd, 'issue') });
  }
  await revalidateConference(conferenceId);
  return { ok: true, message: 'Proceedings saved.' };
}

export async function verifyCameraReady(conferenceId: string, paperId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireConferenceStaff(conferenceId);
  const files = fd.get('files_verified') === 'on', meta = fd.get('metadata_verified') === 'on', copyright = fd.get('copyright_verified') === 'on';
  await supabase.from('camera_ready_submissions').update({ files_verified: files, metadata_verified: meta, verifier_notes: s(fd, 'notes'),
    status: files && meta && copyright ? 'publication_ready' : fd.get('return') === 'on' ? 'returned' : 'publication_verification',
    verified_by: user.id, verified_at: new Date().toISOString() }).eq('paper_id', paperId);
  if (copyright) await supabase.from('copyright_forms').update({ verified: true, verified_by: user.id, verified_at: new Date().toISOString() }).eq('paper_id', paperId);
  await supabase.rpc('set_paper_status', { p_paper: paperId, p_status: files && meta && copyright ? 'publication_ready' : fd.get('return') === 'on' ? 'camera_ready_pending' : 'publication_verification', p_note: s(fd, 'notes') });
  revalidatePath(`/admin/c/${conferenceId}/publication`);
  return { ok: true, message: 'Verification saved.' };
}

export async function publishPaper(conferenceId: string, paperId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId);
  const { error } = await supabase.rpc('publish_paper', { p_paper: paperId, p_section: s(fd, 'section_id'), p_identifier: s(fd, 'identifier'), p_doi: s(fd, 'doi') ?? '',
    p_page_start: Number(s(fd, 'page_start')) || null, p_page_end: Number(s(fd, 'page_end')) || null, p_pdf_path: s(fd, 'pdf_path'),
    p_published_on: s(fd, 'published_on'), p_public: fd.get('is_public') === 'on' });
  if (error) return { error: error.message };
  await revalidateConference(conferenceId);
  return { ok: true, message: 'Paper published to the proceedings page.' };
}

// ------------------------------------------------------------------ certificates
export async function saveCertificateTemplate(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  let layout: unknown;
  try { layout = JSON.parse(String(fd.get('layout'))); if (!Array.isArray(layout)) throw new Error(); } catch { return { error: 'Layout must be a JSON array' }; }
  const row = { conference_id: conferenceId, name: s(fd, 'name') ?? 'Template', cert_type: String(fd.get('cert_type')), page_size: s(fd, 'page_size') ?? 'A4',
    orientation: s(fd, 'orientation') ?? 'landscape', background_path: s(fd, 'background_path'), layout, signatory_ids: fd.getAll('signatory_ids').map(String), is_active: true };
  const id = s(fd, 'id');
  const { error } = id ? await supabase.from('certificate_templates').update(row).eq('id', id) : await supabase.from('certificate_templates').insert(row);
  if (error) return { error: error.message };
  revalidatePath(`/admin/c/${conferenceId}/certificates`);
  return { ok: true, message: 'Template saved. Use Preview to check the layout.' };
}

export async function saveEligibilityRule(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const b = (k: string) => fd.get(k) === 'on';
  const { error } = await supabase.from('certificate_eligibility_rules').upsert({ conference_id: conferenceId, cert_type: String(fd.get('cert_type')),
    require_registration_confirmed: b('require_registration_confirmed'), require_payment_verified: b('require_payment_verified'), require_attendance: b('require_attendance'),
    require_paper_accepted: b('require_paper_accepted'), require_presentation_done: b('require_presentation_done'), require_review_completed: b('require_review_completed') },
    { onConflict: 'conference_id,cert_type' });
  if (error) return { error: error.message };
  revalidatePath(`/admin/c/${conferenceId}/certificates`);
  return { ok: true, message: 'Eligibility rule saved.' };
}

export async function revokeCertificate(conferenceId: string, certId: string, reason: string) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('certificates').update({ status: 'revoked', revoked_reason: reason || 'Revoked by admin' }).eq('id', certId).eq('conference_id', conferenceId);
  await logActivity(conferenceId, 'certificate_revoked', 'certificate', certId, { reason });
  revalidatePath(`/admin/c/${conferenceId}/certificates`);
}

// ------------------------------------------------------------------ attendance & sessions
export async function markAttendance(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireConferenceStaff(conferenceId, true);
  const code = String(fd.get('code') ?? '').trim();
  const { data: reg } = await supabase.from('registrations').select('id, full_name, status').eq('conference_id', conferenceId)
    .or(`registration_code.eq.${code.replace(/[^A-Za-z0-9-]/g, '')},id.eq.${/^[0-9a-f-]{36}$/i.test(code) ? code : '00000000-0000-0000-0000-000000000000'}`).maybeSingle();
  if (!reg) return { error: `No registration found for "${code}"` };
  const session_id = s(fd, 'session_id');
  let existing = supabase.from('attendance_records').select('id, is_present').eq('registration_id', reg.id);
  existing = session_id ? existing.eq('session_id', session_id) : existing.is('session_id', null);
  const { data: prior } = await existing.maybeSingle();
  if (prior?.is_present) return { ok: true, message: `${reg.full_name} was already marked present.` };
  const { error } = prior
    ? await supabase.from('attendance_records').update({ is_present: true, marked_by: user.id, marked_at: new Date().toISOString() }).eq('id', prior.id)
    : await supabase.from('attendance_records').insert({ conference_id: conferenceId, registration_id: reg.id, session_id, method: s(fd, 'method') ?? 'admin', marked_by: user.id, is_present: true });
  if (error) return { error: error.message };
  revalidatePath(`/admin/c/${conferenceId}/attendance`);
  return { ok: true, message: `✓ ${reg.full_name} marked present${reg.status !== 'confirmed' ? ' (note: registration not confirmed)' : ''}.` };
}

export async function importAttendance(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireConferenceStaff(conferenceId, true);
  const file = fd.get('file') as File | null;
  if (!file || !file.size) return { error: 'Choose a CSV with a registration_code column' };
  const rows = parseCsv(await file.text());
  const codes = rows.map((r) => r.registration_code).filter(Boolean);
  const { data: regs } = await supabase.from('registrations').select('id, registration_code').eq('conference_id', conferenceId).in('registration_code', codes);
  const records = (regs ?? []).map((r) => ({ conference_id: conferenceId, registration_id: r.id, session_id: null, method: 'import', marked_by: user.id, is_present: true }));
  let added = 0;
  for (const r of records) { const { error } = await supabase.from('attendance_records').insert(r); if (!error) added++; }
  revalidatePath(`/admin/c/${conferenceId}/attendance`);
  return { ok: true, message: `Marked ${added} new of ${codes.length} codes present (${records.length - added} already recorded).` };
}

export async function correctAttendance(conferenceId: string, recordId: string, present: boolean) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('attendance_records').update({ is_present: present, correction_note: `Corrected ${new Date().toISOString()}` }).eq('id', recordId).eq('conference_id', conferenceId);
  revalidatePath(`/admin/c/${conferenceId}/attendance`);
}

export async function addPaperToSession(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const { data: paper } = await supabase.from('papers').select('id').eq('conference_id', conferenceId).eq('paper_code', String(fd.get('paper_code') ?? '').trim()).maybeSingle();
  if (!paper) return { error: 'Paper ID not found' };
  const { error } = await supabase.from('session_papers').upsert({ session_id: String(fd.get('session_id')), paper_id: paper.id, conference_id: conferenceId,
    slot_order: Number(s(fd, 'slot_order') ?? 0), presenter_name: s(fd, 'presenter_name') });
  if (error) return { error: error.message };
  await revalidateConference(conferenceId);
  return { ok: true, message: 'Paper scheduled.' };
}

export async function markPresented(conferenceId: string, sessionId: string, paperId: string, presented: boolean) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  await supabase.from('session_papers').update({ presented }).eq('session_id', sessionId).eq('paper_id', paperId);
  revalidatePath(`/admin/c/${conferenceId}/agenda`);
}

export async function linkSpeakerToSession(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const { error } = await supabase.from('session_speakers').upsert({ session_id: String(fd.get('session_id')), speaker_id: String(fd.get('speaker_id')) });
  if (error) return { error: error.message };
  await revalidateConference(conferenceId);
  return { ok: true, message: 'Speaker linked.' };
}

// ------------------------------------------------------------------ email
export async function sendBulkEmail(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireConferenceStaff(conferenceId, true);
  const group = String(fd.get('group')); const subject = s(fd, 'subject'); const body = s(fd, 'body_html');
  if (!subject || !body) return { error: 'Subject and body are required' };
  let recipients: { email: string; name: string | null; vars?: Record<string, string> }[] = [];
  if (['all_registered', 'confirmed', 'pending_payment'].includes(group)) {
    let q = supabase.from('registrations').select('email, full_name, registration_code').eq('conference_id', conferenceId).neq('status', 'cancelled');
    if (group === 'confirmed') q = q.eq('status', 'confirmed'); if (group === 'pending_payment') q = q.eq('status', 'pending_payment');
    recipients = ((await q).data ?? []).map((r) => ({ email: r.email, name: r.full_name, vars: { registration_id: r.registration_code } }));
  } else if (['authors_all', 'authors_accepted', 'authors_camera_ready'].includes(group)) {
    const statuses = group === 'authors_accepted' ? ['accepted', 'camera_ready_pending', 'camera_ready_submitted', 'publication_ready', 'published'] : group === 'authors_camera_ready' ? ['camera_ready_pending'] : null;
    let q = supabase.from('paper_authors').select('email, full_name, papers!inner(paper_code, title, status)').eq('conference_id', conferenceId).eq('is_corresponding', true).neq('papers.status', 'draft');
    if (statuses) q = q.in('papers.status', statuses);
    recipients = ((await q).data ?? []).map((r) => { const p = r.papers as unknown as { paper_code: string; title: string }; return { email: r.email, name: r.full_name, vars: { paper_id: p.paper_code, paper_title: p.title } }; });
  } else if (group === 'reviewers') {
    const { data } = await supabase.from('user_roles').select('profiles(email, full_name)').eq('conference_id', conferenceId).eq('role', 'reviewer');
    recipients = (data ?? []).map((r) => { const p = r.profiles as unknown as { email: string; full_name: string }; return { email: p.email, name: p.full_name }; });
  } else if (group === 'custom') {
    recipients = String(fd.get('emails') ?? '').split(/[\s,;]+/).filter((e) => /.+@.+\..+/.test(e)).map((e) => ({ email: e, name: null }));
  }
  const unique = [...new Map(recipients.map((r) => [r.email.toLowerCase(), r])).values()];
  if (!unique.length) return { error: 'No recipients in this group' };
  if (fd.get('preview') === 'on') return { ok: true, message: `Preview: ${unique.length} recipient(s), e.g. ${unique.slice(0, 5).map((r) => r.email).join(', ')}` };
  const { error } = await supabase.from('notification_queue').insert(unique.map((r) => ({ conference_id: conferenceId, to_email: r.email, to_name: r.name, subject, body_html: body,
    variables: { participant_name: r.name ?? '', ...(r.vars ?? {}) }, created_by: user.id })));
  if (error) return { error: error.message };
  await logActivity(conferenceId, 'bulk_email', 'notification', null, { group, count: unique.length, subject });
  processQueue(25).catch(() => {});
  return { ok: true, message: `Queued ${unique.length} email(s). Delivery status appears in the log below.` };
}

export async function runQueueNow(conferenceId: string) {
  await requireConferenceStaff(conferenceId, true);
  await processQueue(100);
  revalidatePath(`/admin/c/${conferenceId}/emails`);
}

// ------------------------------------------------------------------ AI
export async function saveAiSettings(conferenceId: string, _: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  const provider = String(fd.get('provider'));
  if (!['openai', 'gemini', 'ollama'].includes(provider)) return { error: 'Invalid provider' };
  const { data: existing } = await supabase.from('ai_provider_settings').select('id').eq('conference_id', conferenceId).maybeSingle();
  const row = { conference_id: conferenceId, provider, chat_model: s(fd, 'chat_model') ?? '', ollama_base_url: s(fd, 'ollama_base_url'),
    temperature: Number(s(fd, 'temperature') ?? 0.2), is_enabled: fd.get('is_enabled') === 'on', updated_at: new Date().toISOString() };
  const { error } = existing ? await supabase.from('ai_provider_settings').update(row).eq('id', existing.id) : await supabase.from('ai_provider_settings').insert(row);
  if (error) return { error: error.message };
  return { ok: true, message: 'AI settings saved. API keys are read from server environment variables only.' };
}

export async function reindexKnowledge(conferenceId: string) {
  const { supabase } = await requireConferenceStaff(conferenceId, true);
  // Auto-include published website pages so the chatbot always reflects the live site.
  const { data: pages } = await supabase.from('conference_pages').select('page_key, title, body_md').eq('conference_id', conferenceId).eq('status', 'published');
  for (const p of pages ?? []) {
    const title = `Website: ${p.title}`;
    const { data: existing } = await supabase.from('conference_knowledge_documents').select('id').eq('conference_id', conferenceId).eq('title', title).maybeSingle();
    if (existing) await supabase.from('conference_knowledge_documents').update({ content: p.body_md, is_approved: true }).eq('id', existing.id);
    else await supabase.from('conference_knowledge_documents').insert({ conference_id: conferenceId, title, source_type: 'page', content: p.body_md, is_approved: true });
  }
  const { data: docs } = await supabase.from('conference_knowledge_documents').select('id, content').eq('conference_id', conferenceId);
  await supabase.from('knowledge_chunks').delete().eq('conference_id', conferenceId);
  const chunks = (docs ?? []).flatMap((d) => chunkText(d.content ?? '').map((content, i) => ({ document_id: d.id, conference_id: conferenceId, chunk_index: i, content })));
  for (let i = 0; i < chunks.length; i += 200) await supabase.from('knowledge_chunks').insert(chunks.slice(i, i + 200));
  revalidatePath(`/admin/c/${conferenceId}/ai`);
  return { ok: true, message: `Indexed ${docs?.length ?? 0} documents into ${chunks.length} chunks.` };
}
