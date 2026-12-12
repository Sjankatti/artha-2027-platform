'use client';
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center"><p className="font-serif text-3xl font-bold text-brand">Something went wrong</p>
    <p className="max-w-md text-sm text-muted-foreground">{error.digest ? `Reference: ${error.digest}` : 'Please try again.'}</p><button onClick={reset} className="rounded-md bg-brand px-4 py-2 text-white">Try again</button></div>;
}
