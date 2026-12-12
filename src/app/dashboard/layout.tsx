import { Award, FileText, Home, User, UserPlus, ClipboardCheck, Shield } from 'lucide-react';
import { AppShell, type NavItem } from '@/components/app-shell';
import { requireUser, getRoles } from '@/lib/auth';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser('/dashboard');
  const roles = await getRoles(user.id);
  const nav: NavItem[] = [
    { href: '/dashboard', label: 'Overview', icon: <Home className="h-4 w-4" /> },
    { href: '/dashboard/profile', label: 'My profile', icon: <User className="h-4 w-4" /> },
    { href: '/dashboard/register', label: 'Registration', icon: <UserPlus className="h-4 w-4" /> },
    { href: '/dashboard/submit', label: 'Submit paper', icon: <FileText className="h-4 w-4" /> },
    { href: '/dashboard/certificates', label: 'Certificates', icon: <Award className="h-4 w-4" /> },
  ];
  if (roles.some((r) => r.role === 'reviewer')) nav.push({ href: '/reviewer', label: 'Reviewer dashboard', icon: <ClipboardCheck className="h-4 w-4" /> });
  if (roles.some((r) => ['super_admin', 'conference_admin', 'editor'].includes(r.role))) nav.push({ href: '/admin', label: 'Admin', icon: <Shield className="h-4 w-4" /> });
  return <AppShell title="Participant" nav={nav} userEmail={user.email}>{children}</AppShell>;
}
