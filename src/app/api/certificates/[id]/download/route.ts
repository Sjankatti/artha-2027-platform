import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // RLS: recipient sees own non-revoked certificates; admins see all.
  const { data: cert } = await supabase.from('certificates').select('id, serial_number, pdf_path').eq('id', id).maybeSingle();
  if (!cert?.pdf_path) return NextResponse.json({ error: 'Certificate not available' }, { status: 404 });
  const { data } = await createAdminClient().storage.from('certificates').download(cert.pdf_path);
  if (!data) return NextResponse.json({ error: 'File missing' }, { status: 404 });
  return new NextResponse(data, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${cert.serial_number}.pdf"`, 'Cache-Control': 'private, no-store' } });
}
