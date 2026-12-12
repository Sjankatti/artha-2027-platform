'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

declare global { interface Window { Razorpay?: new (o: Record<string, unknown>) => { open: () => void } } }

function loadScript() {
  return new Promise<boolean>((res) => {
    if (window.Razorpay) return res(true);
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => res(true); s.onerror = () => res(false); document.body.appendChild(s);
  });
}

export function RazorpayButton({ registrationId, label }: { registrationId: string; label: string }) {
  const [msg, setMsg] = useState<string | null>(null); const router = useRouter();
  return (
    <div>
      <Button onClick={async () => {
        setMsg(null);
        if (!(await loadScript())) return setMsg('Could not load the payment gateway.');
        const r = await fetch('/api/payments/razorpay/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ registrationId }) });
        const o = await r.json(); if (!r.ok) return setMsg(o.error ?? 'Unable to start payment');
        new window.Razorpay!({
          key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: o.name, description: o.description,
          prefill: o.prefill, theme: { color: '#0B2A5B' },
          handler: async (resp: Record<string, string>) => {
            const v = await fetch('/api/payments/razorpay/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ registrationId, ...resp }) });
            const j = await v.json(); setMsg(v.ok ? 'Payment successful — registration confirmed.' : j.error ?? 'Verification failed'); router.refresh();
          },
        }).open();
      }}>{label}</Button>
      {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
    </div>
  );
}
