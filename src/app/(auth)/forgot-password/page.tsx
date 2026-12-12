import { AuthForm } from '../auth-form';
import { forgotPassword } from '../actions';
export default function Forgot() {
  return <div className="space-y-6"><h1 className="text-3xl font-bold text-brand">Reset password</h1>
    <AuthForm action={forgotPassword} submit="Send reset link" fields={[{ name: 'email', label: 'Email', type: 'email' }]} /></div>;
}
