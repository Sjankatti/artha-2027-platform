import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFImage, rgb, type RGB } from 'pdf-lib';
import { createAdminClient } from '@/lib/supabase/admin';

export function hex(c: string | undefined | null, fallback = '#000000'): RGB {
  const h = (c ?? fallback).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Load a PNG/JPG from /public, an absolute URL, or "bucket:path" in Supabase Storage. SVGs are skipped (returns null). */
export async function loadImage(doc: PDFDocument, src: string | null | undefined): Promise<PDFImage | null> {
  if (!src || /\.svg(\?|$)/i.test(src)) return null;
  try {
    let bytes: Uint8Array;
    if (src.startsWith('/')) bytes = await readFile(path.join(process.cwd(), 'public', src));
    else if (/^https?:\/\//.test(src)) bytes = new Uint8Array(await (await fetch(src)).arrayBuffer());
    else {
      const [bucket, ...rest] = src.split(':');
      const { data } = await createAdminClient().storage.from(bucket).download(rest.join(':'));
      if (!data) return null;
      bytes = new Uint8Array(await data.arrayBuffer());
    }
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    return isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  } catch { return null; }
}

export function wrapText(text: string, maxWidth: number, widthOf: (s: string) => number): string[] {
  const words = text.split(/\s+/); const lines: string[] = []; let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (widthOf(t) > maxWidth && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

/** pdf-lib standard fonts are WinAnsi only — strip characters they cannot encode. */
export function ansi(s: string) {
  return s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/·/g, '-').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}
