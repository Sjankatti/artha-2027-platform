import 'server-only';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { renderTemplate } from '@/lib/utils';
import { ansi, hex, loadImage, wrapText } from './common';

export interface LayoutItem {
  kind: 'text' | 'qr' | 'logo' | 'image' | 'signatures';
  value?: string; src?: string; x?: number; y?: number; w?: number; size?: number;
  align?: 'left' | 'center' | 'right'; font?: 'serif' | 'serif-bold' | 'sans' | 'sans-bold'; color?: string; maxWidth?: number;
}
export interface Signatory { name: string; designation: string | null; signature_path: string | null }

export async function renderCertificate(opts: {
  layout: LayoutItem[]; vars: Record<string, string>; verifyUrl: string; pageSize?: 'A4' | 'Letter';
  orientation?: 'landscape' | 'portrait'; background?: string | null; logo?: string | null;
  signatories?: Signatory[]; primary?: string | null; accent?: string | null;
}) {
  const doc = await PDFDocument.create();
  const [a, b] = opts.pageSize === 'Letter' ? [612, 792] : [595.28, 841.89];
  const [W, H] = opts.orientation === 'portrait' ? [a, b] : [b, a];
  const page = doc.addPage([W, H]);
  const fonts = {
    serif: await doc.embedFont(StandardFonts.TimesRoman),
    'serif-bold': await doc.embedFont(StandardFonts.TimesRomanBold),
    sans: await doc.embedFont(StandardFonts.Helvetica),
    'sans-bold': await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const bg = await loadImage(doc, opts.background);
  if (bg) page.drawImage(bg, { x: 0, y: 0, width: W, height: H });
  else {
    page.drawRectangle({ x: 18, y: 18, width: W - 36, height: H - 36, borderColor: hex(opts.primary, '#0B2A5B'), borderWidth: 3 });
    page.drawRectangle({ x: 26, y: 26, width: W - 52, height: H - 52, borderColor: hex(opts.accent, '#E8A317'), borderWidth: 1 });
  }
  const vars: Record<string, string> = { ...opts.vars, verify_url: opts.verifyUrl };

  for (const it of opts.layout) {
    const x = (it.x ?? 0.5) * W, y = H - (it.y ?? 0.5) * H;
    if (it.kind === 'text' && it.value) {
      const font = fonts[it.font ?? 'serif']; const size = it.size ?? 14;
      const text = ansi(renderTemplate(it.value, vars));
      const lines = it.maxWidth ? wrapText(text, it.maxWidth * W, (s) => font.widthOfTextAtSize(s, size)) : [text];
      lines.forEach((ln, i) => {
        const w = font.widthOfTextAtSize(ln, size);
        const dx = it.align === 'center' ? x - w / 2 : it.align === 'right' ? x - w : x;
        page.drawText(ln, { x: dx, y: y - i * size * 1.25, size, font, color: hex(it.color, '#111111') });
      });
    } else if (it.kind === 'qr') {
      const png = await QRCode.toBuffer(opts.verifyUrl, { margin: 1, width: 300 });
      const img = await doc.embedPng(png); const s = it.size ?? 72;
      page.drawImage(img, { x: x - s / 2, y: y - s / 2, width: s, height: s });
    } else if (it.kind === 'logo' || it.kind === 'image') {
      const img = await loadImage(doc, it.kind === 'logo' ? opts.logo : it.src);
      const w = (it.w ?? 0.1) * W;
      if (img) { const h = (img.height / img.width) * w; page.drawImage(img, { x: x - w / 2, y: y - h / 2, width: w, height: h }); }
      else if (it.kind === 'logo') {
        page.drawCircle({ x, y, size: w / 2, color: hex(opts.primary, '#0B2A5B') });
        const t = 'DSU', f = fonts['serif-bold'], s = w / 3.4;
        page.drawText(t, { x: x - f.widthOfTextAtSize(t, s) / 2, y: y - s / 3, size: s, font: f, color: rgb(1, 1, 1) });
      }
    } else if (it.kind === 'signatures' && opts.signatories?.length) {
      const n = opts.signatories.length, gap = W / (n + 1);
      for (let i = 0; i < n; i++) {
        const s = opts.signatories[i], cx = gap * (i + 1);
        const sig = await loadImage(doc, s.signature_path);
        if (sig) { const w = 110, h = (sig.height / sig.width) * w; page.drawImage(sig, { x: cx - w / 2, y: y + 6, width: w, height: h }); }
        page.drawLine({ start: { x: cx - 75, y }, end: { x: cx + 75, y }, thickness: 0.7, color: rgb(0.2, 0.2, 0.2) });
        const nm = ansi(s.name), ds = ansi(s.designation ?? '');
        page.drawText(nm, { x: cx - fonts['serif-bold'].widthOfTextAtSize(nm, 11) / 2, y: y - 14, size: 11, font: fonts['serif-bold'] });
        page.drawText(ds, { x: cx - fonts.serif.widthOfTextAtSize(ds, 9.5) / 2, y: y - 27, size: 9.5, font: fonts.serif });
      }
    }
  }
  doc.setTitle(`Certificate ${vars.certificate_serial ?? ''}`);
  doc.setCreator('ARTHA Conference Platform — Dayananda Sagar University');
  return doc.save();
}
