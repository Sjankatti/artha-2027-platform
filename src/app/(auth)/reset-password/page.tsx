import { AuthForm } from '../auth-form';
import { resetPassword } from '../actions';
export default function Reset() {
  return <div className="space-y-6"><h1 className="text-3xl font-bold text-brand">Choose a new password</h1>
    <AuthForm action={resetPassword} submit="Update password" fields={[{ name: 'password', label: 'New password', type: 'password', autoComplete: 'new-password' }]} /></div>;
}
