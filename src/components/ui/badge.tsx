import { cn, humanize } from '@/lib/utils';

const tones: Record<string, string> = {
  green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  red: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
  amber: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  blue: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
  gray: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  purple: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
};
export function Badge({ children, tone = 'gray', className }: { children: React.ReactNode; tone?: keyof typeof tones; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>{children}</span>;
}
const STATUS_TONE: Record<string, keyof typeof tones> = {
  draft: 'gray', submitted: 'blue', initial_screening: 'blue', under_review: 'purple', reviewer_assigned: 'purple',
  review_in_progress: 'purple', revision_required: 'amber', revised_submitted: 'blue', re_review: 'purple',
  accepted: 'green', conditionally_accepted: 'green', rejected: 'red', withdrawn: 'gray',
  camera_ready_pending: 'amber', camera_ready_submitted: 'blue', publication_verification: 'purple', publication_ready: 'green', published: 'green',
  confirmed: 'green', pending_payment: 'amber', cancelled: 'gray', verified: 'green', pending: 'amber', failed: 'red', waived: 'green',
  invited: 'amber', completed: 'green', declined: 'gray', in_progress: 'purple', issued: 'green', revoked: 'red', sent: 'green', queued: 'amber',
};
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'gray'}>{humanize(status)}</Badge>;
}
