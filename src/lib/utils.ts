import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }

export function formatDate(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!d) return '';
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...opts }).format(new Date(d));
}
export function formatDateTime(d: string | Date | null | undefined) {
  return formatDate(d, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function formatRange(a?: string | null, b?: string | null) {
  if (!a) return 'Dates to be announced';
  if (!b || a === b) return formatDate(a);
  const da = new Date(a), db = new Date(b);
  if (da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear())
    return `${da.getDate()}–${formatDate(b)}`;
  return `${formatDate(a)} – ${formatDate(b)}`;
}
export function money(amount: number | string, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(amount));
}
export function humanize(s: string | null | undefined) {
  if (!s) return '';
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
/** {{placeholder}} rendering. Values are HTML-escaped when `html` is true. */
export function renderTemplate(tpl: string, vars: Record<string, unknown>, html = false) {
  return tpl.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, k) => {
    const v = vars[k] == null ? '' : String(vars[k]);
    return html ? escapeHtml(v) : v;
  });
}
export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
export function siteUrl(path = '') {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '') + path;
}
export function safeFileName(name: string) {
  return name.normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(-120);
}
export function chunkText(text: string, size = 900, overlap = 150): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  const out: string[] = [];
  for (let i = 0; i < clean.length; i += size - overlap) out.push(clean.slice(i, i + size));
  return out.filter((c) => c.length > 20);
}
