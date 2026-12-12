import Link from 'next/link';
export default function NotFound() {
  return <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center"><p className="font-serif text-6xl font-bold text-brand">404</p><p className="text-muted-foreground">This page doesn’t exist or you don’t have access to it.</p><Link href="/" className="text-brand underline">Go to the conference home</Link></div>;
}
