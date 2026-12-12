import Link from 'next/link';
import { AuthForm } from '../auth-form';
import { signIn, signInWithGoogle } from '../actions';
import { Button } from '@/components/ui/button';

export const metadata = { title: 'Sign in' };
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold text-brand">Sign in</h1><p className="text-sm text-muted-foreground">Access your author, reviewer or admin dashboard.</p></div>
      <AuthForm action={signIn} submit="Sign in" next={next} fields={[{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }, { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' }]} />
      {process.env.NEXT_PUBLIC_ENABLE_GOOGLE_LOGIN === 'true' && (
        <form action={signInWithGoogle}><input type="hidden" name="next" value={next ?? ''} /><Button variant="outline" className="w-full">Continue with Google</Button></form>
      )}
      <div className="flex justify-between text-sm"><Link className="text-brand hover:underline" href="/forgot-password">Forgot password?</Link>
        <Link className="text-brand hover:underline" href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></div>
    </div>
  );
}
