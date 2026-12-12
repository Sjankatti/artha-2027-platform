import Link from 'next/link';
import { BarChart3, Settings, Globe, FileText, Users, ClipboardList, BookOpen, Award, CalendarClock, UserCheck, Mail, Sparkles, History, Mic, Landmark, ListOrdered, CalendarDays, Megaphone, Contact, Tag, Wrench } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { requireConferenceStaff, getRoles } from '@/lib/auth';

export default async function ConferenceAdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, conference, isAdmin, supabase } = await requireConferenceStaff(id);
  const roles = await getRoles(user.id);
  const { data: others } = await supabase.from('conferences').select('id, acronym').order('start_date', { ascending: false });
  const mine = (others ?? []).filter((c) => roles.some((r) => r.role === 'super_admin' || r.conference_id === c.id));
  const b = `/admin/c/${id}`; const i = 'h-4 w-4';
  const nav = [
    { href: b, label: 'Overview & analytics', icon: <BarChart3 className={i} /> },
    ...(isAdmin ? [
      { href: `${b}/settings`, label: 'Conference settings', icon: <Settings className={i} /> },
      { href: `${b}/manage/pages`, label: 'Website pages', icon: <Globe className={i} /> },
      { href: `${b}/manage/tracks`, label: 'Tracks', icon: <ListOrdered className={i} /> },
      { href: `${b}/manage/dates`, label: 'Important dates', icon: <CalendarDays className={i} /> },
      { href: `${b}/manage/speakers`, label: 'Speakers', icon: <Mic className={i} /> },
      { href: `${b}/manage/guests`, label: 'Chief guests', icon: <Landmark className={i} /> },
      { href: `${b}/manage/committees`, label: 'Committees', icon: <Users className={i} /> },
      { href: `${b}/manage/announcements`, label: 'Announcements', icon: <Megaphone className={i} /> },
      { href: `${b}/manage/contacts`, label: 'Contacts', icon: <Contact className={i} /> },
      { href: `${b}/manage/categories`, label: 'Fees & categories', icon: <Tag className={i} /> },
      { href: `${b}/manage/workshops`, label: 'Workshops', icon: <Wrench className={i} /> },
      { href: `${b}/registrations`, label: 'Registrations & payments', icon: <ClipboardList className={i} /> },
    ] : []),
    { href: `${b}/papers`, label: 'Papers & review', icon: <FileText className={i} /> },
    ...(isAdmin ? [{ href: `${b}/users`, label: 'Reviewers & roles', icon: <UserCheck className={i} /> }] : []),
    { href: `${b}/publication`, label: 'Publication', icon: <BookOpen className={i} /> },
    ...(isAdmin ? [
      { href: `${b}/agenda`, label: 'Agenda & sessions', icon: <CalendarClock className={i} /> },
      { href: `${b}/attendance`, label: 'Attendance', icon: <UserCheck className={i} /> },
      { href: `${b}/certificates`, label: 'Certificates', icon: <Award className={i} /> },
      { href: `${b}/emails`, label: 'Email & notifications', icon: <Mail className={i} /> },
      { href: `${b}/ai`, label: 'AI & chatbot', icon: <Sparkles className={i} /> },
      { href: `${b}/audit`, label: 'Audit log', icon: <History className={i} /> },
    ] : []),
  ];
  const switcher = (
    <div className="space-y-1">
      <p className="font-serif text-lg font-bold text-brand">{conference.acronym}</p>
      <div className="flex flex-wrap gap-2 text-xs">{mine.filter((c) => c.id !== id).map((c) => <Link key={c.id} className="text-muted-foreground hover:text-brand" href={`/admin/c/${c.id}`}>{c.acronym}</Link>)}
        <Link className="text-muted-foreground hover:text-brand" href="/admin">All conferences</Link>
        <Link className="text-brand hover:underline" href={`/c/${conference.slug}`} target="_blank">View site ↗</Link></div>
    </div>
  );
  const style = { '--brand': conference.primary_color ?? '#0B2A5B', '--accent': conference.accent_color ?? '#E8A317' } as React.CSSProperties;
  return <div style={style}><AppShell title="Conference admin" nav={nav} userEmail={user.email} switcher={switcher}>{children}</AppShell></div>;
}
