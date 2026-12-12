import Link from 'next/link';
import { AuthForm } from '../auth-form';
import { signUp } from '../actions';

export const metadata = { title: 'Create account' };
export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold text-brand">Create your account</h1><p className="text-sm text-muted-foreground">One account for registration, paper submission and certificates.</p></div>
      <AuthForm action={signUp} submit="Create account" next={next} fields={[{ name: 'full_name', label: 'Full name', autoComplete: 'name' }, { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }, { name: 'password', label: 'Password (min. 8 characters, include a number)', type: 'password', autoComplete: 'new-password' }]} />
      <p className="text-sm">Already registered? <Link className="text-brand hover:underline" href="/login">Sign in</Link></p>
    </div>
  );
}
