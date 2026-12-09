// Reads a WhatsApp "Export chat" text file (Android and iPhone formats, 12- and 24-hour clocks).
// Everything happens on the device; the file is never uploaded.

export interface ChatMessage {
  at: string; // ISO time, in the device's time zone
  sender: string;
  text: string;
  media: boolean;
}

export type DateOrder = 'dmy' | 'mdy';

// Android: "09/12/2026, 22:15 - Name: text"   iPhone: "[09/12/2026, 22:15:03] Name: text"
// Separators vary by locale: / . -   Years can be 2 or 4 digits. Times may end with AM/PM.
const LINE = /^‎?\[?(\d{1,4})[./-](\d{1,2})[./-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]?\s*(?:-\s)?(.*)$/;
const MEDIA = /<media omitted>|<multimedia omitido>|<media e hequr>|(?:image|video|audio|sticker|GIF|document) omitted|imagen omitida|‎?<attached:/i;

interface Raw {
  a: number;
  b: number;
  y: number;
  h: number;
  min: number;
  s: number;
  ampm?: string;
  rest: string;
}

function guessOrder(rows: Raw[]): DateOrder {
  if (rows.some((r) => r.a > 12)) return 'dmy';
  if (rows.some((r) => r.b > 12)) return 'mdy';
  return 'dmy';
}

function toDate(r: Raw, order: DateOrder): Date | undefined {
  const [day, month] = order === 'dmy' ? [r.a, r.b] : [r.b, r.a];
  const year = r.y < 100 ? 2000 + r.y : r.y;
  let hour = r.h;
  if (r.ampm) {
    const pm = /p/i.test(r.ampm);
    if (pm && hour < 12) hour += 12;
    if (!pm && hour === 12) hour = 0;
  }
  const d = new Date(year, month - 1, day, hour, r.min, r.s);
  return Number.isNaN(d.getTime()) || d.getMonth() !== month - 1 ? undefined : d;
}

export function parseWhatsApp(text: string, order?: DateOrder): { messages: ChatMessage[]; order: DateOrder } {
  const rows: Raw[] = [];
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/[‎‏ ]/g, (c) => (c === ' ' ? ' ' : ''));
    const m = LINE.exec(line);
    if (m) {
      // ISO-like "2026-12-09" exports put the year first.
      let [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (a > 31) [a, b, y] = [Number(m[3]), Number(m[2]), Number(m[1])];
      rows.push({ a, b, y, h: Number(m[4]), min: Number(m[5]), s: Number(m[6] ?? 0), ampm: m[7], rest: m[8] ?? '' });
    } else if (rows.length && line.trim()) {
      rows[rows.length - 1]!.rest += `\n${line}`;
    }
  }
  const useOrder = order ?? guessOrder(rows);
  const messages: ChatMessage[] = [];
  for (const r of rows) {
    const sep = r.rest.indexOf(': ');
    if (sep <= 0) continue; // system lines ("Messages are end-to-end encrypted", "X joined")
    const at = toDate(r, useOrder);
    if (!at) continue;
    const sender = r.rest.slice(0, sep).trim();
    const body = r.rest.slice(sep + 2).trim();
    messages.push({ at: at.toISOString(), sender, text: body, media: MEDIA.test(body) });
  }
  return { messages, order: useOrder };
}

export function senders(messages: ChatMessage[]): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.sender, (counts.get(m.sender) ?? 0) + 1);
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/** Reads an exported chat: the .txt itself, or the .txt inside an iPhone .zip export. */
export async function readExport(file: Blob & { name: string }): Promise<{ text: string; bytes: Uint8Array<ArrayBuffer> }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith('.zip') || (bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    const { unzipSync, strFromU8 } = await import('fflate');
    const files = unzipSync(bytes, { filter: (f) => f.name.toLowerCase().endsWith('.txt') });
    const txt = Object.values(files)[0];
    if (!txt) throw new Error('no chat');
    return { text: strFromU8(txt), bytes };
  }
  return { text: new TextDecoder().decode(bytes), bytes };
}
