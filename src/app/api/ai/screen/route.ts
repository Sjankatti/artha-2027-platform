import { NextResponse, type NextRequest } from 'next/server';
import { staffCheck } from '@/lib/auth';
import { chat, parseJson } from '@/lib/ai/llm';
import { PROMPTS } from '@/lib/ai/prompts';
import { getManuscriptText } from '@/lib/paper-text';

export async function POST(req: NextRequest) {
  const { paperId } = await req.json().catch(() => ({}));
  const { createClient } = await import('@/lib/supabase/server');
  const { data: p } = await (await createClient()).from('papers').select('id, conference_id, title, abstract, keywords, paper_type, conference_tracks(title)').eq('id', paperId).maybeSingle();
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const auth = await staffCheck(p.conference_id);
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const [{ data: tracks }, { data: authors }] = await Promise.all([
    auth.supabase.from('conference_tracks').select('title, description').eq('conference_id', p.conference_id),
    auth.supabase.from('paper_authors').select('full_name, email, paper_affiliations(institution)').eq('paper_id', paperId)]);
  try {
    const text = await getManuscriptText(paperId, 40_000);
    const out = await chat([{ role: 'system', content: PROMPTS.screening }, { role: 'user', content:
      `TRACKS:\n${(tracks ?? []).map((t) => `- ${t.title}: ${t.description ?? ''}`).join('\n')}\n\nSUBMITTED METADATA:\nTitle: ${p.title}\nAbstract: ${p.abstract}\nKeywords: ${p.keywords.join(', ')}\nTrack: ${(p.conference_tracks as unknown as { title: string })?.title}\nAuthors: ${(authors ?? []).map((a) => `${a.full_name} <${a.email}> ${(a.paper_affiliations ?? []).map((x: { institution: string }) => x.institution).join('/') || '[NO AFFILIATION]'}`).join('; ')}\n\nMANUSCRIPT TEXT:\n${text}` }],
      { conferenceId: p.conference_id, userId: auth.user.id, feature: 'paper_screening', json: true });
    const report = parseJson<Record<string, unknown>>(out);
    await auth.supabase.from('ai_screening_reports').insert({ conference_id: p.conference_id, paper_id: paperId, kind: 'screening', report, created_by: auth.user.id });
    return NextResponse.json({ result: { advisory: 'AI screening is advisory only. It does not accept or reject papers.', ...report } });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
