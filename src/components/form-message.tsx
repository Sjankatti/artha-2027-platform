import { CheckCircle2, AlertCircle } from 'lucide-react';
export type ActionResult = { ok?: boolean; error?: string; message?: string } | null;
export function FormMessage({ state }: { state: ActionResult }) {
  if (!state || (!state.error && !state.message)) return null;
  return state.error
    ? <p role="alert" className="flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"><AlertCircle className="h-4 w-4" />{state.error}</p>
    : <p role="status" className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><CheckCircle2 className="h-4 w-4" />{state.message}</p>;
}
