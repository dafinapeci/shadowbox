import { describe, expect, it } from 'vitest';
import { parseWhatsApp, senders } from '../src/lib/chatImport';

const android = `09/12/2026, 21:58 - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.
09/12/2026, 22:15 - Alex: Why are you ignoring me
09/12/2026, 22:16 - Alex: Answer me.
I know you saw it
09/12/2026, 22:20 - Lena: Please stop
13/12/2026, 01:02 - Alex: <Media omitted>`;

const iphone = `[09/12/2026, 22:15:03] Alex: You blocked me? Cute.
[10/12/2026, 07:01:44] ‎Lena: Leave me alone
[10/12/2026, 07:02:10] Alex: ‎image omitted`;

const us = `12/9/26, 10:15 PM - Alex: I know where you live
12/13/26, 12:05 AM - Alex: See you soon`;

describe('WhatsApp chat import', () => {
  it('reads Android exports with multi-line messages and skips system lines', () => {
    const { messages, order } = parseWhatsApp(android);
    expect(order).toBe('dmy');
    expect(messages).toHaveLength(4);
    expect(messages[1]!.text).toBe('Answer me.\nI know you saw it');
    expect(new Date(messages[0]!.at).getHours()).toBe(22);
    expect(messages[3]!.media).toBe(true);
    expect(senders(messages)).toEqual([{ name: 'Alex', count: 3 }, { name: 'Lena', count: 1 }]);
  });

  it('reads iPhone exports with seconds and hidden direction marks', () => {
    const { messages } = parseWhatsApp(iphone);
    expect(messages.map((m) => m.sender)).toEqual(['Alex', 'Lena', 'Alex']);
    expect(new Date(messages[1]!.at).getMinutes()).toBe(1);
    expect(messages[2]!.media).toBe(true);
  });

  it('detects month-first dates and 12-hour times', () => {
    const { messages, order } = parseWhatsApp(us);
    expect(order).toBe('mdy');
    const d = new Date(messages[1]!.at);
    expect([d.getMonth(), d.getDate(), d.getHours()]).toEqual([11, 13, 0]);
    expect(new Date(messages[0]!.at).getHours()).toBe(22);
  });

  it('returns nothing for a file that is not a chat', () => {
    expect(parseWhatsApp('hello world\nnot a chat').messages).toEqual([]);
  });
});

describe('reading export files', () => {
  it('reads the chat inside an iPhone .zip export', async () => {
    const { zipSync, strToU8 } = await import('fflate');
    const { readExport } = await import('../src/lib/chatImport');
    const zip = zipSync({ '_chat.txt': strToU8(iphone), 'IMG-0001.jpg': new Uint8Array([1, 2, 3]) });
    const file = new File([zip], 'WhatsApp Chat - Alex.zip', { type: 'application/zip' });
    const { text, bytes } = await readExport(file);
    expect(parseWhatsApp(text).messages).toHaveLength(3);
    expect(bytes.length).toBe(zip.length);
  });
});
