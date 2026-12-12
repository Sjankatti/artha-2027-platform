'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import type { ActionResult } from '@/components/form-message';

export async function respondToAssignment(fd: FormData) {
  const { supabase } = await requireUser();
  const status = fd.get('response') === 'accept' ? 'accepted' : 'declined';
  await supabase.from('paper_reviewer_assignments').update({ status }).eq('id', String(fd.get('assignment_id')));
  revalidatePath('/reviewer');
}

export async function declareConflict(fd: FormData) {
  const { supabase, user } = await requireUser();
  const assignmentId = String(fd.get('assignment_id'));
  const { data: a } = await supabase.from('paper_reviewer_assignments').select('paper_id, conference_id').eq('id', assignmentId).single();
  if (!a) return;
  await supabase.from('reviewer_conflicts').insert({ conference_id: a.conference_id, paper_id: a.paper_id, reviewer_id: user.id, declared_by: user.id, reason: String(fd.get('reason') ?? '') });
  await supabase.from('paper_reviewer_assignments').update({ status: 'declined' }).eq('id', assignmentId);
  redirect('/reviewer');
}

export async function submitReview(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { supabase } = await requireUser();
  const assignmentId = String(fd.get('assignment_id'));
  const keys = String(fd.get('criteria_keys') ?? '').split(',').filter(Boolean);
  const scores: Record<string, number> = {};
  for (const k of keys) {
    const v = Number(fd.get(`score_${k}`));
    if (Number.isNaN(v)) return { error: `Score missing for ${k}` };
    scores[k] = v;
  }
  const overall = Number(fd.get('overall_score'));
  const rec = String(fd.get('recommendation'));
  const toAuthor = String(fd.get('comments_to_author') ?? '').trim();
  if (toAuthor.length < 50) return { error: 'Comments to authors should be at least 50 characters.' };
  if (!['accept', 'minor_revision', 'major_revision', 'reject'].includes(rec)) return { error: 'Choose a recommendation' };
  const { error } = await supabase.rpc('submit_review', { p_assignment: assignmentId, p_scores: scores, p_overall: overall, p_rec: rec,
    p_to_author: toAuthor, p_confidential: String(fd.get('confidential_comments') ?? ''), p_used_ai: fd.get('used_ai') === 'on' });
  if (error) return { error: error.message };
  revalidatePath('/reviewer');
  return { ok: true, message: 'Review submitted. Thank you!' };
}
