import 'server-only';
import writeXlsxFile from 'write-excel-file/node';

export type Rows = Record<string, unknown>[];

export function toCsv(rows: Rows): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = v == null ? '' : Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV/formula injection guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n');
}

export async function toXlsx(rows: Rows, sheet = 'Export'): Promise<Buffer> {
  const cols = rows.length ? Object.keys(rows[0]) : ['empty'];
  const data = [
    cols.map((c) => ({ value: c, fontWeight: 'bold' as const })),
    ...rows.map((r) => cols.map((c) => {
      const v = r[c];
      if (v == null) return null;
      if (typeof v === 'number' || typeof v === 'boolean') return { value: v };
      return { value: Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v) };
    })),
  ];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (writeXlsxFile as any)(data, { sheet }).toBuffer();
}

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let cur: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { cur.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; cur.push(f); rows.push(cur); cur = []; f = ''; }
    else f += c;
  }
  if (f || cur.length) { cur.push(f); rows.push(cur); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.replace(/^﻿/, '').trim().toLowerCase().replace(/\s+/g, '_'));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}
