import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { staffCheck } from '@/lib/auth';
import { chat, parseJson } from '@/lib/ai/llm';
import { PROMPTS } from '@/lib/ai/prompts';
import { getManuscriptText } from '@/lib/paper-text';

/** Metadata extraction. Available to the paper's submitter and conference staff. Results are shown for confirmation, never auto-saved. */
export async function POST(req: NextRequest) {
  const { paperId } = await req.json().catch(() => ({}));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { data: p } = await supabase.from('papers').select('id, conference_id, submitter_id').eq('id', paperId).maybeSingle();
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (p.submitter_id !== user.id && !(await staffCheck(p.conference_id))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const text = await getManuscriptText(paperId, 15_000);
    const out = await chat([{ role: 'system', content: PROMPTS.metadata }, { role: 'user', content: text }], { conferenceId: p.conference_id, userId: user.id, feature: 'metadata_extraction', json: true });
    const result = parseJson<Record<string, unknown>>(out);
    await supabase.from('ai_screening_reports').insert({ conference_id: p.conference_id, paper_id: paperId, kind: 'metadata', report: result, created_by: user.id });
    return NextResponse.json({ result: { note: 'Extracted by AI — compare with submitted metadata. Not saved as authoritative.', ...result } });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
