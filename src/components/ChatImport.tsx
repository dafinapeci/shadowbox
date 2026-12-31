// Import a whole WhatsApp chat: pick the person, then every message is explained on the device,
// sealed in order, and covered by one trusted timestamp. The original export is kept too.
import { useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { usePrefs } from '../state/prefs';
import { parseWhatsApp, readExport, senders, type ChatMessage, type DateOrder } from '../lib/chatImport';
import { analyzeLocally } from '../lib/classifier';
import { makeSeal } from '../lib/seal';
import { randomId, sha256Hex } from '../lib/crypto';
import { toB64 } from '../lib/encoding';
import { saveItems } from '../lib/vault';
import type { EvidenceItem } from '../lib/types';

const MAX = 500;

export function ChatImport({ onDone }: { onDone: () => void }) {
  const { t, locale, formatDate } = useI18n();
  const { session, items, refresh, stampMissing } = useVault();
  const { countryInfo } = usePrefs();
  const [file, setFile] = useState<{ name: string; type: string; bytes: Uint8Array<ArrayBuffer>; text: string } | null>(null);
  const [order, setOrder] = useState<DateOrder>('dmy');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [who, setWho] = useState('');
  const [onlyThem, setOnlyThem] = useState(true);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [done, setDone] = useState<number | null>(null);

  async function choose(f: File) {
    setError('');
    setDone(null);
    try {
      const { text, bytes } = await readExport(f);
      const parsed = parseWhatsApp(text);
      if (!parsed.messages.length) throw new Error('empty');
      setFile({ name: f.name, type: f.type || 'text/plain', bytes, text });
      setOrder(parsed.order);
      setMessages(parsed.messages);
      setWho(senders(parsed.messages)[0]!.name);
    } catch {
      setError(t('import.notChat'));
      setFile(null);
    }
  }

  function reorder(o: DateOrder) {
    if (!file) return;
    setOrder(o);
    setMessages(parseWhatsApp(file.text, o).messages);
  }

  const selected = messages.filter((m) => !onlyThem || m.sender === who).slice(0, MAX);
  const people = senders(messages);

  async function run() {
    if (!session || !file || !selected.length) return;
    setProgress({ n: 0, total: selected.length + 1 });
    let previous = items[items.length - 1]?.seal;
    const first = selected[0]!.at;
    const last = selected[selected.length - 1]!.at;

    // 1. The original export file, as received from WhatsApp.
    const exportItem: EvidenceItem = {
      id: randomId(),
      content: {
        kind: 'note', platform: 'whatsapp', occurredAt: last, sender: who,
        text: t('import.exportText', { who, n: selected.length, from: formatDate(first, false), to: formatDate(last, false) }),
        fileHash: await sha256Hex(file.bytes),
      },
      file: { name: file.name, mime: file.name.toLowerCase().endsWith('.zip') ? 'application/zip' : 'text/plain', dataB64: toB64(file.bytes) },
      seal: undefined as never,
      note: t('import.note'),
    };
    exportItem.seal = await makeSeal(exportItem.content, previous, session.privateJwk);
    previous = exportItem.seal;
    const all = [exportItem];
    setProgress({ n: 1, total: selected.length + 1 });

    // 2. Each message, explained on the device and sealed in order.
    for (const [i, m] of selected.entries()) {
      const content = { kind: 'message' as const, platform: 'whatsapp' as const, occurredAt: m.at, sender: m.sender, text: m.text };
      const seal = await makeSeal(content, previous, session.privateJwk);
      previous = seal;
      const analysis = m.media ? undefined : { ...analyzeLocally(m.text, t, countryInfo.emergency), source: 'local' as const, analyzedAt: new Date().toISOString(), locale };
      all.push({ id: randomId(), content, seal, note: t('import.note'), ...(analysis ? { analysis } : {}) });
      if (i % 10 === 0) setProgress({ n: i + 2, total: selected.length + 1 });
    }
    try {
      await saveItems(session, all);
    } catch {
      // Nothing was saved. The warning at the top says why.
      setProgress(null);
      window.scrollTo(0, 0);
      return;
    }
    await refresh();
    // 3. One trusted timestamp on the newest item covers all of them.
    await stampMissing().catch(() => {});
    setProgress(null);
    setDone(selected.length);
  }

  if (done !== null) {
    return (
      <section className="card stack">
        <p className="callout callout-ok" role="status" style={{ margin: 0 }}>✓ {t('import.done', { n: done })}</p>
        <div className="row">
          <button className="btn btn-primary" onClick={onDone}>{t('analyze.viewEvidence')}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="card stack" aria-labelledby="import-h">
      <h2 id="import-h" style={{ fontSize: '1.2rem', margin: 0 }}>📥 {t('import.title')}</h2>
      <p className="small muted" style={{ margin: 0 }}>{t('import.help')}</p>
      <div className="row">
        <input id="chat-file" type="file" accept=".txt,.zip,text/plain,application/zip" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) choose(f); e.target.value = ''; }} />
        <label htmlFor="chat-file" className="btn btn-ghost" style={{ cursor: 'pointer' }}>📂 {t('import.choose')}</label>
        {file && <span className="small muted">{file.name} · {t('import.found', { n: messages.length })}</span>}
      </div>
      {error && <p className="error-text" role="alert" style={{ margin: 0 }}>{error}</p>}
      {file && messages.length > 0 && !progress && (
        <>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label" style={{ marginBottom: 6 }}>{t('import.who')}</legend>
            <div className="segmented">
              {people.map((p) => (
                <label key={p.name}>
                  <input type="radio" name="who" checked={who === p.name} onChange={() => setWho(p.name)} />
                  <span>{p.name} ({p.count})</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="row small" style={{ gap: 6 }}>
            <input type="checkbox" checked={onlyThem} onChange={(e) => setOnlyThem(e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--plum)' }} />
            {t('import.onlyThem', { who })}
          </label>
          <div className="row small">
            <span className="muted">{t('import.dates')}</span>
            <select className="lang-select" value={order} onChange={(e) => reorder(e.target.value as DateOrder)} aria-label={t('import.dates')}>
              <option value="dmy">{t('import.dmy')}</option>
              <option value="mdy">{t('import.mdy')}</option>
            </select>
          </div>
          {selected.length > 0 && (
            <ol className="import-preview">
              {selected.slice(0, 4).map((m, i) => (
                <li key={i}><span className="muted">{formatDate(m.at)}</span> · <strong>{m.sender}</strong>: {m.text.slice(0, 120)}</li>
              ))}
              {selected.length > 4 && <li className="muted">{t('import.more', { n: selected.length - 4 })}</li>}
            </ol>
          )}
          {messages.filter((m) => !onlyThem || m.sender === who).length > MAX && <p className="small callout callout-warn" style={{ margin: 0 }}>{t('import.tooMany', { max: MAX })}</p>}
          <div>
            <button className="btn btn-primary" disabled={!selected.length} onClick={run}>{t('import.run', { n: selected.length })}</button>
          </div>
        </>
      )}
      {progress && (
        <div role="status" aria-live="polite">
          <div className="small">{t('import.progress', { n: progress.n, total: progress.total })}</div>
          <div className="bar-track" style={{ marginTop: 6 }}><div className="bar-fill" style={{ width: `${(progress.n / progress.total) * 100}%` }} /></div>
        </div>
      )}
    </section>
  );
}
