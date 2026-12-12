import { NextResponse, type NextRequest } from 'next/server';
import { zipSync } from 'fflate';
import { staffCheck } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const maxDuration = 300;
export async function GET(req: NextRequest) {
  const conferenceId = req.nextUrl.searchParams.get('conference') ?? '';
  const auth = await staffCheck(conferenceId, true);
  if (!auth) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { data: certs } = await auth.supabase.from('certificates').select('serial_number, cert_type, recipient_name, pdf_path').eq('conference_id', conferenceId).neq('status', 'revoked').not('pdf_path', 'is', null).limit(2000);
  const db = createAdminClient(); const files: Record<string, Uint8Array> = {};
  for (const c of certs ?? []) {
    const { data } = await db.storage.from('certificates').download(c.pdf_path!);
    if (data) files[`${c.cert_type}/${c.serial_number}_${c.recipient_name.replace(/[^\w]+/g, '_').slice(0, 40)}.pdf`] = new Uint8Array(await data.arrayBuffer());
  }
  const zip = zipSync(files, { level: 0 });
  return new NextResponse(Buffer.from(zip), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="certificates.zip"` } });
}
