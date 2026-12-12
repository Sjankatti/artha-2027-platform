import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { letterResponse } from '@/lib/letters';
import { formatDateTime, humanize, money } from '@/lib/utils';

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: r } = await supabase.from('registrations').select('*, registration_categories(name), registration_payments(amount, method, reference_number, status, verified_at)').eq('id', id).maybeSingle();
  if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const { data: conf } = await supabase.from('conferences').select('*').eq('id', r.conference_id).single();
  const paid = (r.registration_payments ?? []).filter((p: { status: string }) => p.status === 'verified');
  return letterResponse(conf, `${r.registration_code}-receipt.pdf`, {
    heading: r.payment_status === 'verified' ? 'REGISTRATION & PAYMENT RECEIPT' : 'REGISTRATION ACKNOWLEDGEMENT', reference: r.registration_code,
    paragraphs: [`Registration details for ${conf.title}. Present this document (QR code) at the registration desk for check-in.`],
    table: [['Registration ID', r.registration_code], ['Name', r.full_name], ['Institution', r.institution ?? ''], ['Category', r.registration_categories?.name ?? ''],
      ['Attendance mode', humanize(r.attendance_mode)], ['Fee', money(r.fee_amount, r.currency)], ['Registration status', humanize(r.status)], ['Payment status', humanize(r.payment_status)],
      ...paid.map((p: { amount: number; method: string; reference_number: string | null; verified_at: string }) => [`Payment (${p.method})`, `${money(p.amount, r.currency)} · ref ${p.reference_number ?? '-'} · ${formatDateTime(p.verified_at)}`] as [string, string]),
      ...(r.gst_number ? [['GSTIN', r.gst_number] as [string, string]] : [])],
    verifyUrl: r.registration_code, // QR encodes the registration ID for the attendance check-in desk
  });
}
