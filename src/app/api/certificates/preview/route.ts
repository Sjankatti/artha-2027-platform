import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { staffCheck } from '@/lib/auth';
import { buildPdf, certVars } from '@/lib/certificates';

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: tpl } = await supabase.from('certificate_templates').select('*').eq('id', req.nextUrl.searchParams.get('template') ?? '').maybeSingle();
  if (!tpl || !(await staffCheck(tpl.conference_id, true))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data: conf } = await supabase.from('conferences').select('*').eq('id', tpl.conference_id).single();
  const vars = { ...certVars(conf, tpl.cert_type, { name: 'Dr. Sample Participant', institution: 'Sample Institute of Technology', extra: { registration_id: `${conf.paper_code_prefix}-REG-0000` } },
    { paper_code: `${conf.paper_code_prefix}-000`, title: 'A Sample Paper Title on Sustainable Growth' }, 'A. Author, B. Author'), certificate_serial: `${conf.paper_code_prefix}-CERT-PREVIEW` };
  const bytes = await buildPdf(conf, tpl, vars, 'PREVIEW');
  return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="preview.pdf"' } });
}
