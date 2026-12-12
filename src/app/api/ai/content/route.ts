import { NextResponse, type NextRequest } from 'next/server';
import { staffCheck } from '@/lib/auth';
import { chat } from '@/lib/ai/llm';
import { PROMPTS } from '@/lib/ai/prompts';

export async function POST(req: NextRequest) {
  const { conferenceId, instruction, pageKey } = await req.json().catch(() => ({}));
  if (!conferenceId || !instruction || String(instruction).length > 2000) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const auth = await staffCheck(conferenceId, true);
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { data: conf } = await auth.supabase.from('conferences').select('title, acronym, theme, institution_name, venue_name').eq('id', conferenceId).single();
  const { data: tracks } = await auth.supabase.from('conference_tracks').select('title').eq('conference_id', conferenceId);
  try {
    const text = await chat([
      { role: 'system', content: PROMPTS.content },
      { role: 'user', content: `Conference: ${conf?.title} (${conf?.acronym}). Theme: ${conf?.theme}. Organiser: ${conf?.institution_name}. Tracks: ${(tracks ?? []).map((t) => t.title).join('; ')}.\nPage: ${pageKey ?? 'general'}.\nInstruction: ${instruction}\nReturn Markdown only, no preamble.` },
    ], { conferenceId, userId: auth.user.id, feature: 'content_assistant' });
    return NextResponse.json({ text: text.replace(/^```(markdown)?\s*|```\s*$/g, '').trim() });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
