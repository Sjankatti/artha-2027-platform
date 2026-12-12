import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.svg|brand/|api/notifications/process|api/payments/razorpay/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
