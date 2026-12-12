import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Service-role client. BYPASSES RLS. Server-only: background jobs (email queue,
 * certificate PDF storage, payment webhooks). Never import from client components.
 * Always perform an explicit authorization check before using it on behalf of a user.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any>(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
