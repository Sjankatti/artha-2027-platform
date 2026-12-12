import 'server-only';
import { createClient } from '@/lib/supabase/server';
import type { Conference } from '@/lib/types';

/** Resolve the conference for dashboard pages from ?c=slug, falling back to the default conference. */
export async function resolveConference(slug?: string | null) {
  const supabase = await createClient();
  const s = slug || process.env.DEFAULT_CONFERENCE_SLUG || 'artha-2027';
  const { data } = await supabase.from('conferences').select('*').eq('slug', s).maybeSingle();
  const { data: all } = await supabase.from('conferences').select('slug, acronym').eq('status', 'active').order('start_date', { ascending: false });
  return { conference: data as Conference | null, conferences: all ?? [] };
}
