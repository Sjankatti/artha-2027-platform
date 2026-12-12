import 'server-only';
import crypto from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';

export function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string) {
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET ?? '').update(`${orderId}|${paymentId}`).digest('hex');
  return expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

/** Idempotently marks a gateway payment verified and confirms the registration. */
export async function confirmGatewayPayment(orderId: string, paymentId: string, payload: unknown) {
  const db = createAdminClient();
  const { data: pay } = await db.from('registration_payments').select('id, registration_id, conference_id, status, amount').eq('reference_number', orderId).maybeSingle();
  if (!pay) throw new Error('Unknown order');
  await db.from('payment_transactions').upsert({ conference_id: pay.conference_id, payment_id: pay.id, provider: 'razorpay', provider_order_id: orderId, provider_payment_id: paymentId, raw_payload: payload as object, status: 'captured', amount: pay.amount },
    { onConflict: 'provider,provider_payment_id' });
  if (pay.status === 'verified') return pay;
  await db.from('registration_payments').update({ status: 'verified', verified_at: new Date().toISOString(), notes: `Razorpay ${paymentId}` }).eq('id', pay.id);
  const { data: reg } = await db.from('registrations').update({ payment_status: 'verified', status: 'confirmed' }).eq('id', pay.registration_id).select('email, full_name, registration_code').single();
  if (reg) await db.from('notification_queue').insert({ conference_id: pay.conference_id, template_key: 'payment_confirmation', to_email: reg.email, to_name: reg.full_name, subject: 'Payment verified', body_html: '',
    variables: { participant_name: reg.full_name, registration_id: reg.registration_code, registration_status: 'confirmed' } });
  return pay;
}
