'use server';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { siteUrl } from '@/lib/utils';
import type { ActionResult } from '@/components/form-message';

const safeNext = (n: FormDataEntryValue | null) => { const s = String(n ?? ''); return s.startsWith('/') && !s.startsWith('//') ? s : '/dashboard'; };

export async function signIn(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: String(fd.get('email')), password: String(fd.get('password')) });
  if (error) return { error: error.message === 'Email not confirmed' ? 'Please verify your email address first (check your inbox).' : 'Invalid email or password.' };
  redirect(safeNext(fd.get('next')));
}

const SignUp = z.object({
  full_name: z.string().min(2).max(120), email: z.email(),
  password: z.string().min(8, 'Password must be at least 8 characters').regex(/[A-Za-z]/).regex(/\d/, 'Include at least one number'),
});
export async function signUp(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const parsed = SignUp.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email, password: parsed.data.password,
    options: { data: { full_name: parsed.data.full_name }, emailRedirectTo: siteUrl(`/auth/callback?next=${encodeURIComponent(safeNext(fd.get('next')))}`) },
  });
  if (error) return { error: error.message };
  return { ok: true, message: 'Account created. Check your email to verify your address, then sign in.' };
}

export async function forgotPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(String(fd.get('email')), { redirectTo: siteUrl('/auth/callback?next=/reset-password') });
  return { ok: true, message: 'If an account exists for that email, a reset link has been sent.' };
}

export async function resetPassword(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const pw = String(fd.get('password'));
  if (pw.length < 8) return { error: 'Password must be at least 8 characters.' };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return { error: error.message };
  redirect('/dashboard');
}

export async function signInWithGoogle(fd: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: siteUrl(`/auth/callback?next=${encodeURIComponent(safeNext(fd.get('next')))}`) } });
  if (error || !data.url) redirect('/login?error=oauth');
  redirect(data.url);
}
