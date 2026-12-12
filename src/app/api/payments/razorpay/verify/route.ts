import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { verifyRazorpaySignature, confirmGatewayPayment } from '@/lib/payments';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  const { data: reg } = await supabase.from('registrations').select('id').eq('id', b.registrationId).eq('user_id', user.id).maybeSingle();
  if (!reg) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!b.razorpay_order_id || !b.razorpay_payment_id || !b.razorpay_signature || !verifyRazorpaySignature(b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature))
    return NextResponse.json({ error: 'Payment signature verification failed' }, { status: 400 });
  try { await confirmGatewayPayment(b.razorpay_order_id, b.razorpay_payment_id, b); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
  return NextResponse.json({ ok: true });
}
