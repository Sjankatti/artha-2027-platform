import 'server-only';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import { ansi, hex, loadImage, wrapText } from './common';

/** Formal letter/receipt on DSU letterhead: acceptance letters, receipts, publication confirmations. */
export async function renderLetter(opts: {
  institution: string; tagline?: string | null; logo?: string | null; conferenceTitle: string;
  heading: string; reference?: string; date: string; paragraphs: string[]; table?: [string, string][];
  signOff?: { name: string; designation: string }; verifyUrl?: string; primary?: string | null; accent?: string | null;
}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); const W = 595.28; let y = 790;
  const serif = await doc.embedFont(StandardFonts.TimesRoman), bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const navy = hex(opts.primary, '#0B2A5B'), gold = hex(opts.accent, '#E8A317');
  const logo = await loadImage(doc, opts.logo);
  if (logo) { const h = 54, w = (logo.width / logo.height) * h; page.drawImage(logo, { x: 50, y: y - 40, width: w, height: h }); }
  else { page.drawCircle({ x: 77, y: y - 13, size: 26, color: navy }); page.drawText('DSU', { x: 63, y: y - 18, size: 13, font: bold, color: rgb(1, 1, 1) }); }
  page.drawText(ansi(opts.institution), { x: 120, y: y - 6, size: 17, font: bold, color: navy });
  if (opts.tagline) page.drawText(ansi(opts.tagline), { x: 120, y: y - 22, size: 10, font: serif, color: gold });
  const titleLines = wrapText(ansi(opts.conferenceTitle), W - 170, (s) => serif.widthOfTextAtSize(s, 9)).slice(0, 2);
  titleLines.forEach((ln, i) => page.drawText(ln, { x: 120, y: y - 35 - i * 11, size: 9, font: serif, color: rgb(0.3, 0.3, 0.3) }));
  y -= 58 + (titleLines.length - 1) * 11; page.drawLine({ start: { x: 50, y }, end: { x: W - 50, y }, thickness: 1.5, color: gold });
  y -= 26;
  if (opts.reference) page.drawText(ansi(`Ref: ${opts.reference}`), { x: 50, y, size: 10.5, font: serif });
  page.drawText(ansi(`Date: ${opts.date}`), { x: W - 50 - serif.widthOfTextAtSize(`Date: ${opts.date}`, 10.5), y, size: 10.5, font: serif });
  y -= 34; const hd = ansi(opts.heading);
  page.drawText(hd, { x: (W - bold.widthOfTextAtSize(hd, 15)) / 2, y, size: 15, font: bold, color: navy });
  y -= 30;
  for (const p of opts.paragraphs) {
    for (const ln of wrapText(ansi(p), W - 100, (s) => serif.widthOfTextAtSize(s, 11.5))) { page.drawText(ln, { x: 50, y, size: 11.5, font: serif }); y -= 16; }
    y -= 8;
  }
  if (opts.table?.length) {
    for (const [k, v] of opts.table) {
      page.drawText(ansi(k), { x: 60, y, size: 11, font: bold });
      for (const [i, ln] of wrapText(ansi(v), W - 260, (s) => serif.widthOfTextAtSize(s, 11)).entries()) page.drawText(ln, { x: 210, y: y - i * 14, size: 11, font: serif });
      y -= 14 * Math.max(1, wrapText(ansi(v), W - 260, (s) => serif.widthOfTextAtSize(s, 11)).length) + 4;
    }
    y -= 10;
  }
  if (opts.signOff) {
    y -= 30;
    page.drawText(ansi(opts.signOff.name), { x: 50, y, size: 11.5, font: bold });
    page.drawText(ansi(opts.signOff.designation), { x: 50, y: y - 15, size: 10.5, font: serif });
  }
  if (opts.verifyUrl) {
    const img = await doc.embedPng(await QRCode.toBuffer(opts.verifyUrl, { margin: 1, width: 240 }));
    page.drawImage(img, { x: W - 130, y: 60, width: 80, height: 80 });
  }
  page.drawText('This document was generated electronically by the conference management system.', { x: 50, y: 40, size: 8.5, font: serif, color: rgb(0.45, 0.45, 0.45) });
  return doc.save();
}
