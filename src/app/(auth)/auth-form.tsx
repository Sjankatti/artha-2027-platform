'use client';
import { useActionState } from 'react';
import { Input, Field } from '@/components/ui/input';
import { SubmitButton } from '@/components/submit-button';
import { FormMessage, type ActionResult } from '@/components/form-message';

type Action = (s: ActionResult, fd: FormData) => Promise<ActionResult>;
export function AuthForm({ action, fields, submit, next }: { action: Action; submit: string; next?: string;
  fields: { name: string; label: string; type?: string; autoComplete?: string }[] }) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      {fields.map((f) => <Field key={f.name} label={f.label}><Input name={f.name} type={f.type ?? 'text'} autoComplete={f.autoComplete} required /></Field>)}
      <FormMessage state={state} />
      <SubmitButton className="w-full" pendingText="Please wait…">{submit}</SubmitButton>
    </form>
  );
}
