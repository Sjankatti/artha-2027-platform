import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function POST(req: NextRequest) {
  const { registrationId } = await req.json().catch(() => ({}));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { data: reg } = await supabase.from('registrations').select('*, conferences(acronym, title)').eq('id', registrationId).eq('user_id', user.id).maybeSingle();
  if (!reg) return NextResponse.json({ error: 'Registration not found' }, { status: 404 });
  if (['verified', 'waived'].includes(reg.payment_status)) return NextResponse.json({ error: 'Already paid' }, { status: 400 });
  const keyId = process.env.RAZORPAY_KEY_ID, secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) return NextResponse.json({ error: 'Online payment is not configured' }, { status: 503 });
  const amount = Math.round(Number(reg.fee_amount) * 100); // fee is server-computed (DB trigger), never trusted from the client
  const r = await fetch('https://api.razorpay.com/v1/orders', { method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, currency: reg.currency, receipt: reg.registration_code, notes: { registration_id: reg.id } }) });
  const order = await r.json();
  if (!r.ok) return NextResponse.json({ error: order.error?.description ?? 'Gateway error' }, { status: 502 });
  const db = createAdminClient();
  const { data: pay } = await db.from('registration_payments').insert({ conference_id: reg.conference_id, registration_id: reg.id, amount: reg.fee_amount, currency: reg.currency, method: 'gateway', reference_number: order.id, status: 'pending' }).select('id').single();
  await db.from('payment_transactions').insert({ conference_id: reg.conference_id, payment_id: pay?.id, provider: 'razorpay', provider_order_id: order.id, amount: reg.fee_amount, currency: reg.currency, raw_payload: order, status: 'created' });
  return NextResponse.json({ keyId, orderId: order.id, amount, currency: reg.currency, name: reg.conferences?.acronym, description: `Registration ${reg.registration_code}`, prefill: { name: reg.full_name, email: reg.email, contact: reg.mobile ?? '' } });
}
