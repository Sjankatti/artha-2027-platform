'use client';
import { useActionState } from 'react';
import { FormMessage, type ActionResult } from '@/components/form-message';
import { SubmitButton } from '@/components/submit-button';

type Action = (s: ActionResult, fd: FormData) => Promise<ActionResult>;
export function ActionForm({ action, children, submit = 'Save', className, hideSubmit, variant }: {
  action: Action; children: React.ReactNode; submit?: string; className?: string; hideSubmit?: boolean; variant?: 'default' | 'accent' | 'outline' | 'destructive';
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className={className ?? 'space-y-4'}>
      {children}
      <FormMessage state={state} />
      {!hideSubmit && <SubmitButton variant={variant}>{submit}</SubmitButton>}
    </form>
  );
}
