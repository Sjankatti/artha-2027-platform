import 'server-only';
import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { AppRole } from '@/lib/types';

export async function getUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function requireUser(next = '/dashboard') {
  const { supabase, user } = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase, user };
}

export async function getRoles(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from('user_roles').select('role, conference_id').eq('user_id', userId);
  return (data ?? []) as { role: AppRole; conference_id: string | null }[];
}

export async function isSuperAdmin(userId: string) {
  return (await getRoles(userId)).some((r) => r.role === 'super_admin' && r.conference_id === null);
}

/** Returns the conference if the user is admin/editor (or super admin) for it; 404 otherwise. */
export async function requireConferenceStaff(conferenceId: string, adminOnly = false) {
  const { supabase, user } = await requireUser('/admin');
  const roles = await getRoles(user.id);
  const superAdmin = roles.some((r) => r.role === 'super_admin');
  const ok = superAdmin || roles.some((r) => r.conference_id === conferenceId &&
    (r.role === 'conference_admin' || (!adminOnly && r.role === 'editor')));
  if (!ok) notFound();
  const { data: conference } = await supabase.from('conferences').select('*').eq('id', conferenceId).single();
  if (!conference) notFound();
  const isAdmin = superAdmin || roles.some((r) => r.conference_id === conferenceId && r.role === 'conference_admin');
  return { supabase, user, conference, isAdmin, superAdmin };
}

/** For Route Handlers: returns null instead of redirecting. */
export async function staffCheck(conferenceId: string, adminOnly = false) {
  const { supabase, user } = await getUser();
  if (!user) return null;
  const roles = await getRoles(user.id);
  const ok = roles.some((r) => r.role === 'super_admin') || roles.some((r) => r.conference_id === conferenceId &&
    (r.role === 'conference_admin' || (!adminOnly && r.role === 'editor')));
  return ok ? { supabase, user } : null;
}
