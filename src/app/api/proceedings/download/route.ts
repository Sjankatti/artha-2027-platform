import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

/** Public download of PUBLISHED proceedings files via short-lived signed URLs (buckets stay private). */
export async function GET(req: NextRequest) {
  const supabase = await createClient(); // RLS: anon sees only published/public rows
  const paper = req.nextUrl.searchParams.get('paper'), proceedings = req.nextUrl.searchParams.get('proceedings');
  let ref: string | null = null;
  if (paper) ref = (await supabase.from('published_papers').select('pdf_path').eq('id', paper).eq('is_public', true).maybeSingle()).data?.pdf_path ?? null;
  else if (proceedings) ref = (await supabase.from('proceedings').select('full_pdf_path').eq('id', proceedings).eq('is_published', true).maybeSingle()).data?.full_pdf_path ?? null;
  if (!ref) return NextResponse.json({ error: 'Not available' }, { status: 404 });
  const [bucket, ...rest] = ref.split(':');
  if (!['proceedings', 'camera-ready-files'].includes(bucket)) return NextResponse.json({ error: 'Invalid file' }, { status: 400 });
  const { data } = await createAdminClient().storage.from(bucket).createSignedUrl(rest.join(':'), 300);
  if (!data) return NextResponse.json({ error: 'File missing' }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
