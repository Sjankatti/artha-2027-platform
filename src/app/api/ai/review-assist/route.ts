import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { chat, parseJson } from '@/lib/ai/llm';
import { PROMPTS } from '@/lib/ai/prompts';
import { getManuscriptText } from '@/lib/paper-text';

export async function POST(req: NextRequest) {
  const { assignmentId } = await req.json().catch(() => ({}));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { data: a } = await supabase.from('paper_reviewer_assignments').select('paper_id, conference_id, reviewer_id, status').eq('id', assignmentId).maybeSingle();
  if (!a || a.reviewer_id !== user.id || ['declined', 'withdrawn'].includes(a.status)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    const text = await getManuscriptText(a.paper_id, 50_000);
    const out = await chat([{ role: 'system', content: PROMPTS.reviewAssist }, { role: 'user', content: text }], { conferenceId: a.conference_id, userId: user.id, feature: 'review_assist', json: true });
    const result = parseJson<Record<string, unknown>>(out);
    await supabase.from('ai_screening_reports').insert({ conference_id: a.conference_id, paper_id: a.paper_id, kind: 'review_assist', report: result, created_by: user.id }).then(() => {}, () => {});
    return NextResponse.json({ result: { notice: 'AI-generated assistance. Verify against the manuscript; do not copy into your review without checking.', ...result } });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
