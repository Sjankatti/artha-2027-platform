import { ClipboardCheck, Home, User } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { requireUser } from '@/lib/auth';

export default async function ReviewerLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser('/reviewer');
  return <AppShell title="Reviewer" userEmail={user.email} nav={[
    { href: '/reviewer', label: 'Assigned papers', icon: <ClipboardCheck className="h-4 w-4" /> },
    { href: '/dashboard/profile', label: 'Expertise & profile', icon: <User className="h-4 w-4" /> },
    { href: '/dashboard', label: 'Participant dashboard', icon: <Home className="h-4 w-4" /> },
  ]}>{children}</AppShell>;
}
