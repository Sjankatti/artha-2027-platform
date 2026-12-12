import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { staffCheck } from '@/lib/auth';
import { issueOne } from '@/lib/certificates';

/** Reissue (e.g. after a name correction): revokes the old certificate and issues a new number with current profile data. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: old } = await supabase.from('certificates').select('*').eq('id', id).maybeSingle();
  if (!old) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const auth = await staffCheck(old.conference_id, true);
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const [{ data: conf }, { data: tpl }, { data: reg }] = await Promise.all([
    supabase.from('conferences').select('*').eq('id', old.conference_id).single(),
    supabase.from('certificate_templates').select('*').eq('id', old.template_id).single(),
    old.registration_id ? supabase.from('registrations').select('full_name, institution').eq('id', old.registration_id).single() : Promise.resolve({ data: null }),
  ]);
  if (!tpl) return NextResponse.json({ error: 'Template missing' }, { status: 400 });
  await issueOne(supabase, conf, tpl, { name: reg?.full_name ?? old.recipient_name, institution: reg?.institution ?? old.recipient_institution, userId: old.recipient_user_id,
    registrationId: old.registration_id, paperId: old.paper_id, extra: old.data?.vars ? { registration_id: old.data.vars.registration_id ?? '' } : {} }, old.id);
  return NextResponse.redirect(new URL(`/admin/c/${old.conference_id}/certificates`, req.url), { status: 303 });
}
