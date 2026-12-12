import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { confirmGatewayPayment } from '@/lib/payments';

/** Razorpay webhook (payment.captured). Configure the URL and RAZORPAY_WEBHOOK_SECRET in the Razorpay dashboard. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const sig = req.headers.get('x-razorpay-signature') ?? '';
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET ?? '').update(raw).digest('hex');
  if (!process.env.RAZORPAY_WEBHOOK_SECRET || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)))
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  const evt = JSON.parse(raw);
  const p = evt?.payload?.payment?.entity;
  if (evt.event === 'payment.captured' && p?.order_id) { try { await confirmGatewayPayment(p.order_id, p.id, evt); } catch { /* unknown order: ignore */ } }
  return NextResponse.json({ received: true });
}
