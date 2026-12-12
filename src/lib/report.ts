// Builds the PDF evidence report in the browser with pdf-lib.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';
import type { TFunction } from '../i18n';
import type { Key } from '../i18n/en';
import { fromB64 } from './encoding';
import { computeRadar } from './radar';
import { tsaLabel } from './seal';
import { timestampCover } from './coverage';
import { CASE_ACTIONS, type EvidenceItem } from './types';
import { people, type Aliases } from './aliases';

export type Audience = 'police' | 'school' | 'lawyer' | 'platform' | 'self';

export interface ReportOptions {
  audience: Audience;
  name?: string;
  includeContent: boolean;
  /** Use the copies with hidden parts where she made them. */
  useRedacted?: boolean;
  aliases?: Aliases;
  verifyUrl: string;
  keyFingerprint: string;
  t: TFunction;
  formatDate: (iso: string, withTime?: boolean) => string;
}

const A4 = { w: 595.28, h: 841.89 };
const M = 50;
const INK = rgb(0.133, 0.102, 0.18);
const MUTED = rgb(0.42, 0.39, 0.47);
const PLUM = rgb(0.357, 0.165, 0.525);
const LINE = rgb(0.894, 0.863, 0.824);
const SEV = [
  rgb(0.6, 0.64, 0.68), rgb(0.17, 0.54, 0.55), rgb(0.77, 0.54, 0.07),
  rgb(0.85, 0.38, 0.17), rgb(0.82, 0.21, 0.16), rgb(0.56, 0.11, 0.08),
];

/** Standard PDF fonts only cover Windows-1252. Map common characters and drop the rest. */
export function pdfSafe(text: string): string {
  return text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[   ]/g, ' ')
    .replace(/\r/g, '')
    // Keep everything Windows-1252 (the standard PDF fonts' encoding) can show, e.g. the bullet in a masked phone number.
    .replace(/[^\n\x20-\x7E\u00A0-\u00FF\u20AC\u201A\u0192\u201E\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2022\u02DC\u2122\u0161\u203A\u0153\u017E\u0178]/gu, '?');
}

class Writer {
  page!: PDFPage;
  y = 0;
  pages: PDFPage[] = [];
  constructor(private doc: PDFDocument, public font: PDFFont, public bold: PDFFont) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pages.push(this.page);
    this.y = A4.h - M;
  }
  ensure(h: number) {
    if (this.y - h < M + 20) this.newPage();
  }
  wrap(text: string, size: number, width: number, font = this.font): string[] {
    const out: string[] = [];
    for (const para of pdfSafe(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const tryLine = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(tryLine, size) <= width) line = tryLine;
        else {
          if (line) out.push(line);
          // Break very long words (hashes, URLs).
          let w = word;
          while (font.widthOfTextAtSize(w, size) > width) {
            let cut = w.length;
            while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > width) cut--;
            out.push(w.slice(0, cut));
            w = w.slice(cut);
          }
          line = w;
        }
      }
      out.push(line);
    }
    return out;
  }
  text(text: string, opts: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; x?: number; width?: number; gap?: number } = {}) {
    const size = opts.size ?? 10;
    const font = opts.font ?? this.font;
    const x = opts.x ?? M;
    const width = opts.width ?? A4.w - M - x;
    const lh = size * 1.35;
    for (const line of this.wrap(text, size, width, font)) {
      this.ensure(lh);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: opts.color ?? INK });
      this.y -= lh;
    }
    this.y -= opts.gap ?? 4;
  }
  rule() {
    this.ensure(10);
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.8, color: LINE });
    this.y -= 10;
  }
}

async function embedImage(doc: PDFDocument, mime: string, b64: string): Promise<PDFImage | undefined> {
  try {
    const bytes = fromB64(b64);
    if (mime === 'image/png') return await doc.embedPng(bytes);
    if (mime === 'image/jpeg' || mime === 'image/jpg') return await doc.embedJpg(bytes);
  } catch {
    // unsupported or damaged image: the fingerprint still stands in for it
  }
  return undefined;
}

export async function buildReportPdf(items: EvidenceItem[], o: ReportOptions): Promise<Uint8Array> {
  const { t, formatDate } = o;
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(t('pdf.title')));
  doc.setCreator('Shadowbox');
  doc.setProducer('Shadowbox');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const w = new Writer(doc, font, bold);
  const ordered = [...items].sort((a, b) => a.content.occurredAt.localeCompare(b.content.occurredAt));

  // ---- Title band
  w.page.drawRectangle({ x: 0, y: A4.h - 110, width: A4.w, height: 110, color: INK });
  w.page.drawRectangle({ x: M, y: A4.h - 76, width: 18, height: 18, color: rgb(0.54, 0.33, 0.72) });
  w.page.drawText('Shadowbox', { x: M + 26, y: A4.h - 73, size: 12, font: bold, color: rgb(1, 1, 1) });
  w.page.drawText(pdfSafe(t('pdf.title')), { x: M, y: A4.h - 98, size: 18, font: bold, color: rgb(1, 1, 1) });
  w.y = A4.h - 130;
  w.text(t('pdf.generated', { date: formatDate(new Date().toISOString()) }), { color: MUTED, size: 9 });
  w.text(o.name?.trim() ? t('pdf.preparedBy', { name: o.name.trim() }) : t('pdf.anonymous'), { size: 10, font: bold });
  w.text(t(`pdf.for.${o.audience}` as Key), { size: 10, gap: 12 });

  // ---- Summary
  const radar = computeRadar(items, undefined, o.aliases ?? {});
  const who = people(ordered.map((i) => i.content.sender), o.aliases ?? {});
  const senders = who.map((p) => (p.accounts.length > 1 || p.accounts[0] !== p.person ? `${p.person} (${p.accounts.join(', ')})` : p.person));
  const maxSev = Math.max(0, ...ordered.map((i) => i.analysis?.severity ?? 0));
  w.text(t('pdf.summary'), { size: 13, font: bold, color: PLUM, gap: 6 });
  const rows: Array<[string, string]> = [
    [t('pdf.items'), String(ordered.length)],
    [t('pdf.period'), ordered.length ? `${formatDate(ordered[0]!.content.occurredAt, false)} - ${formatDate(ordered[ordered.length - 1]!.content.occurredAt, false)}` : '-'],
    [t('pdf.accounts'), senders.length ? senders.join(', ') : '-'],
    [t('pdf.highest'), `${maxSev}/5 (${t(`severity.${maxSev}` as Key)})`],
  ];
  const reportedTo = CASE_ACTIONS.filter((x) => x !== 'told_someone').map((x) => [x, ordered.filter((i) => i.actions?.[x]).length] as const).filter(([, n]) => n > 0);
  if (reportedTo.length) rows.push([t('pdf.actions'), reportedTo.map(([x, n]) => `${t(`action.${x}` as Key)}: ${n}/${ordered.length}`).join('; ')]);
  if (radar.enough) rows.push([t('pdf.radar'), `${t(`radar.level.${radar.level}`)}: ${radar.reasons.slice(0, 4).map((r) => t(r.key as Key, r.params)).join('; ')}`]);
  for (const [k, v] of rows) {
    const startY = w.y;
    w.text(k, { size: 10, font: bold, width: 120 });
    const afterLabel = w.y;
    w.y = startY;
    w.text(v, { size: 10, x: M + 130 });
    w.y = Math.min(w.y, afterLabel);
  }
  w.y -= 6;

  // ---- Severity chart
  if (radar.points.length >= 2) {
    const ch = 110;
    w.ensure(ch + 30);
    const x0 = M + 20, x1 = A4.w - M, y0 = w.y - ch, y1 = w.y - 6;
    const times = radar.points.map((p) => new Date(p.at).getTime());
    const tmin = Math.min(...times), tmax = Math.max(...times);
    const px = (tm: number) => (tmax === tmin ? (x0 + x1) / 2 : x0 + ((tm - tmin) / (tmax - tmin)) * (x1 - x0));
    const py = (s: number) => y0 + (s / 5) * (y1 - y0);
    for (let s = 0; s <= 5; s++) {
      w.page.drawLine({ start: { x: x0, y: py(s) }, end: { x: x1, y: py(s) }, thickness: 0.5, color: LINE });
      w.page.drawText(String(s), { x: M + 4, y: py(s) - 3, size: 7, font, color: MUTED });
    }
    radar.points.forEach((p, i) => {
      if (i > 0) {
        const q = radar.points[i - 1]!;
        w.page.drawLine({ start: { x: px(times[i - 1]!), y: py(q.severity) }, end: { x: px(times[i]!), y: py(p.severity) }, thickness: 1.5, color: PLUM });
      }
    });
    radar.points.forEach((p, i) => w.page.drawCircle({ x: px(times[i]!), y: py(p.severity), size: 4, color: SEV[p.severity] }));
    w.y = y0 - 8;
    w.text(t('radar.chart'), { size: 8, color: MUTED, gap: 10 });
  }

  // ---- Timeline
  const covers = timestampCover(items);
  w.text(t('pdf.timeline'), { size: 13, font: bold, color: PLUM, gap: 6 });
  for (const item of ordered) {
    const c = item.content;
    const a = item.analysis;
    // Keep an item on one page when it fits: estimate its height first.
    const bodyWidth = A4.w - 2 * M - 10;
    const textLines = o.includeContent
      ? w.wrap(c.text ?? '', 10, bodyWidth).length + w.wrap(a?.summary ?? '', 9, bodyWidth).length + w.wrap(item.note ?? '', 9, bodyWidth).length
      : 1;
    const imageHeight = o.includeContent && item.file ? 310 : 0;
    w.ensure(Math.min(A4.h - 2 * M - 40, 120 + textLines * 13.5 + imageHeight));
    w.rule();
    const sev = a?.severity ?? 0;
    w.page.drawRectangle({ x: M, y: w.y - 12, width: 4, height: 12, color: SEV[sev] });
    w.text(`${t('pdf.item', { n: item.seal.record.index + 1 })} · ${formatDate(c.occurredAt)}`, { size: 11, font: bold, x: M + 10, gap: 2 });
    const meta = [`${t('pdf.platform')}: ${t(`platform.${c.platform}` as Key)}`, c.sender ? `${t('pdf.sender')}: ${c.sender}` : ''].filter(Boolean).join('    |    ');
    w.text(meta, { size: 9, color: MUTED });

    if (o.includeContent) {
      if (c.text) {
        w.text(`${t('pdf.message')}:`, { size: 9, font: bold, gap: 1 });
        w.text(c.text, { size: 10, x: M + 10 });
      }
      if (c.url) w.text(`${t('pdf.link')}: ${c.url}`, { size: 9 });
      if (item.file) {
        const red = o.useRedacted && item.redacted ? item.redacted : undefined;
        const img = await embedImage(doc, red?.mime ?? item.file.mime, red?.dataB64 ?? item.file.dataB64);
        if (img) {
          const maxW = 240, maxH = 300;
          const scale = Math.min(maxW / img.width, maxH / img.height, 1);
          const iw = img.width * scale, ih = img.height * scale;
          w.ensure(ih + 8);
          w.page.drawImage(img, { x: M + 10, y: w.y - ih, width: iw, height: ih });
          w.page.drawRectangle({ x: M + 10, y: w.y - ih, width: iw, height: ih, borderColor: LINE, borderWidth: 0.8 });
          w.y -= ih + 8;
          if (red) w.text(t('pdf.redacted'), { size: 8, color: MUTED });
        } else {
          w.text(item.file.name, { size: 9, color: MUTED });
        }
      }
    } else {
      w.text(t('pdf.contentWithheld'), { size: 9, color: MUTED });
    }

    if (a) {
      const label = `${t('pdf.assessment')}: ${sev}/5 ${t(`severity.${sev}` as Key)}${a.categories.length ? ' - ' + a.categories.map((x) => t(`cat.${x}`)).join(', ') : ''}`;
      w.text(label, { size: 9, font: bold, gap: 1 });
      if (o.includeContent) w.text(a.summary, { size: 9, x: M + 10 });
    }
    const done = CASE_ACTIONS.filter((x) => item.actions?.[x]);
    if (done.length) w.text(`${t('pdf.actions')}: ${done.map((x) => `${t(`action.${x}` as Key)} (${formatDate(item.actions![x]!, false)})`).join('; ')}`, { size: 9 });
    if (item.note && o.includeContent) {
      w.text(`${t('pdf.note')}: ${item.note}`, { size: 9, color: MUTED });
    }
    w.text(t('pdf.sealed', { time: formatDate(item.seal.record.savedAt), hash: '' }), { size: 8, color: MUTED, gap: 0 });
    w.text(item.seal.sealHash, { size: 7.5, font: mono, color: MUTED, gap: 1 });
    const ts = item.seal.timestamp;
    const cov = covers.get(item.id);
    const tsLine = ts
      ? t('pdf.timestamp', { time: formatDate(ts.genTime), tsa: tsaLabel(ts.tsa) })
      : cov
        ? t('pdf.covered', { n: cov.index + 1, time: formatDate(cov.ts.genTime), tsa: tsaLabel(cov.ts.tsa) })
        : t('pdf.noTimestamp');
    w.text(tsLine, { size: 8, color: ts || cov ? rgb(0.12, 0.44, 0.29) : rgb(0.54, 0.33, 0), gap: 6 });
  }

  // ---- How to verify
  w.ensure(200);
  w.rule();
  w.text(t('pdf.verifyTitle'), { size: 13, font: bold, color: PLUM, gap: 6 });
  const qr = await QRCode.toDataURL(o.verifyUrl, { margin: 1, width: 240, errorCorrectionLevel: 'M' });
  const qrImg = await doc.embedPng(fromB64(qr.split(',')[1]!));
  const qrSize = 92;
  const top = w.y;
  w.page.drawImage(qrImg, { x: A4.w - M - qrSize, y: top - qrSize, width: qrSize, height: qrSize });
  const textWidth = A4.w - 2 * M - qrSize - 16;
  for (const k of ['pdf.verify1', 'pdf.verify2', 'pdf.verify3', 'pdf.verify4'] as const) {
    w.text(t(k, { url: o.verifyUrl }), { size: 9.5, width: textWidth });
  }
  w.y = Math.min(w.y, top - qrSize - 8);
  w.text(t('pdf.key', { fp: o.keyFingerprint }), { size: 9, font: bold });
  w.text(t('pdf.disclaimer'), { size: 8, color: MUTED });

  // ---- Page numbers
  w.pages.forEach((p, i) => {
    const label = pdfSafe(t('pdf.page', { n: i + 1, total: w.pages.length }));
    p.drawText(label, { x: A4.w - M - font.widthOfTextAtSize(label, 8), y: 24, size: 8, font, color: MUTED });
    p.drawText('Shadowbox', { x: M, y: 24, size: 8, font, color: MUTED });
  });

  return doc.save();
}

export { download } from './download';
