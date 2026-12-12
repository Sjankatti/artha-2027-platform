import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { staffCheck } from '@/lib/auth';
import { chat, parseJson } from '@/lib/ai/llm';
import { PROMPTS } from '@/lib/ai/prompts';

const tok = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));

/** Hybrid: deterministic keyword-overlap score (always available) + optional LLM re-ranking with explanations. */
export async function POST(req: NextRequest) {
  const { paperId } = await req.json().catch(() => ({}));
  const supabase = await createClient();
  const { data: p } = await supabase.from('papers').select('id, conference_id, title, abstract, keywords, conference_tracks(title), paper_authors(email)').eq('id', paperId).maybeSingle();
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const auth = await staffCheck(p.conference_id, true);
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const [{ data: pool }, { data: conflicts }, { data: load }] = await Promise.all([
    supabase.from('reviewer_profiles').select('user_id, max_load, profiles(full_name, email, institution, research_interests), reviewer_expertise(keyword)').eq('conference_id', p.conference_id).eq('is_active', true),
    supabase.from('reviewer_conflicts').select('reviewer_id').eq('paper_id', paperId),
    supabase.from('paper_reviewer_assignments').select('reviewer_id, paper_id, status').eq('conference_id', p.conference_id).in('status', ['invited', 'accepted', 'in_progress']),
  ]);
  const authorEmails = new Set((p.paper_authors ?? []).map((a: { email: string }) => a.email));
  const blocked = new Set((conflicts ?? []).map((c) => c.reviewer_id));
  const paperTokens = tok(`${p.title} ${p.abstract} ${p.keywords.join(' ')} ${(p.conference_tracks as unknown as { title: string })?.title ?? ''}`);
  const candidates = (pool ?? []).map((r) => {
    const prof = r.profiles as unknown as { full_name: string; email: string; institution: string | null; research_interests: string[] };
    const kws = [...(r.reviewer_expertise ?? []).map((e: { keyword: string }) => e.keyword), ...(prof?.research_interests ?? [])];
    const matching = kws.filter((k) => [...tok(k)].some((t) => paperTokens.has(t)));
    const openLoad = (load ?? []).filter((l) => l.reviewer_id === r.user_id).length;
    return { reviewer_id: r.user_id, name: prof?.full_name, institution: prof?.institution, keywords: kws, matching_keywords: matching,
      similarity: kws.length ? Number((matching.length / Math.max(3, kws.length)).toFixed(2)) : 0, open_load: openLoad, max_load: r.max_load,
      excluded: blocked.has(r.user_id) || authorEmails.has(prof?.email) || (load ?? []).some((l) => l.reviewer_id === r.user_id && l.paper_id === paperId) };
  }).filter((c) => !c.excluded && c.open_load < c.max_load).sort((a, b) => b.similarity - a.similarity);

  let ranked: { reviewer_id: string; similarity: number; matching_keywords: string[]; explanation: string }[] = candidates.slice(0, 5).map((c) => ({
    reviewer_id: c.reviewer_id, similarity: c.similarity, matching_keywords: c.matching_keywords, explanation: c.matching_keywords.length ? `Keyword overlap: ${c.matching_keywords.join(', ')}` : 'No direct keyword overlap' }));
  let mode = 'keyword';
  try {
    const out = await chat([{ role: 'system', content: PROMPTS.reviewers }, { role: 'user', content:
      `PAPER\nTitle: ${p.title}\nAbstract: ${p.abstract}\nKeywords: ${p.keywords.join(', ')}\n\nREVIEWERS\n${candidates.slice(0, 25).map((c) => `id=${c.reviewer_id} | ${c.name} | ${c.institution ?? ''} | expertise: ${c.keywords.join(', ')} | load ${c.open_load}/${c.max_load}`).join('\n')}` }],
      { conferenceId: p.conference_id, userId: auth.user.id, feature: 'reviewer_recommendation', json: true });
    const valid = new Set(candidates.map((c) => c.reviewer_id));
    const llm = parseJson<{ recommendations: typeof ranked }>(out).recommendations?.filter((r) => valid.has(r.reviewer_id));
    if (llm?.length) { ranked = llm.slice(0, 5); mode = 'llm'; }
  } catch { /* keyword ranking stands */ }
  await supabase.from('ai_reviewer_recommendations').insert(ranked.map((r) => ({ conference_id: p.conference_id, paper_id: paperId, reviewer_id: r.reviewer_id,
    similarity: r.similarity, matching_keywords: r.matching_keywords, explanation: r.explanation })));
  const name = new Map(candidates.map((c) => [c.reviewer_id, `${c.name}${c.institution ? ` (${c.institution})` : ''} — load ${c.open_load}/${c.max_load}`]));
  return NextResponse.json({ result: { method: mode === 'llm' ? 'LLM re-ranked (explanations by AI)' : 'Keyword similarity', note: 'Suggestions only — assign reviewers manually after review.',
    recommendations: ranked.map((r) => ({ reviewer: name.get(r.reviewer_id), similarity: r.similarity, matching_keywords: r.matching_keywords, explanation: r.explanation })) } });
}
