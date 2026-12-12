import { NextResponse, type NextRequest } from 'next/server';
import { processQueue } from '@/lib/email';
import { createAdminClient } from '@/lib/supabase/admin';

/** Cron endpoint: queue review reminders, then send queued email. Protect with CRON_SECRET (Authorization: Bearer <secret>). */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { data: reminders } = await createAdminClient().rpc('queue_review_reminders', { days_ahead: 3 });
  const result = await processQueue(200);
  return NextResponse.json({ reminders_queued: reminders ?? 0, ...result });
}
export const GET = POST; // Vercel Cron issues GET requests
