// "Ask for advice": Claude when available, built-in answers always. Kept in memory only.
import { useRef, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { usePrefs } from '../state/prefs';
import { computeRadar } from '../lib/radar';
import { ReadAloud } from './ReadAloud';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
  builtIn?: boolean;
}

const QUESTIONS = [1, 2, 3, 4] as const;

export function AdviceChat() {
  const { t, locale } = useI18n();
  const { items, aiAvailable, aliases } = useVault();
  const { countryInfo } = usePrefs();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [shareContext, setShareContext] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const ai = aiAvailable === true;

  const scrollDown = () => requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }));

  function context() {
    const r = computeRadar(items, undefined, aliases);
    const dates = items.map((i) => new Date(i.content.occurredAt).getTime()).filter((n) => !Number.isNaN(n));
    const days = dates.length ? Math.round((Math.max(...dates) - Math.min(...dates)) / 86_400_000) : 0;
    return { level: r.enough ? r.level : undefined, categories: r.categories.map((c) => c.category), incidents: items.length, days };
  }

  async function ask(question: string, builtInIndex?: number) {
    const q = question.trim();
    if (!q || busy) return;
    setFailed(false);
    const history: Msg[] = [...messages, { role: 'user', content: q }];
    setMessages(history);
    setDraft('');
    scrollDown();
    if (!ai) {
      if (builtInIndex) {
        setMessages([...history, { role: 'assistant', content: t(`advice.a${builtInIndex}` as 'advice.a1', { number: countryInfo.emergency }), builtIn: true }]);
        scrollDown();
      }
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/advice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history.map(({ role, content }) => ({ role, content })),
          locale,
          emergency: countryInfo.emergency,
          ...(shareContext ? { context: context() } : {}),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { reply } = (await res.json()) as { reply: string };
      setMessages([...history, { role: 'assistant', content: reply }]);
    } catch {
      // Fall back to the built-in answer when there is one; otherwise say so.
      if (builtInIndex) setMessages([...history, { role: 'assistant', content: t(`advice.a${builtInIndex}` as 'advice.a1', { number: countryInfo.emergency }), builtIn: true }]);
      else setFailed(true);
    } finally {
      setBusy(false);
      scrollDown();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void ask(draft);
  }

  return (
    <section className="card stack" aria-labelledby="advice-h">
      <div>
        <h2 id="advice-h" style={{ fontSize: '1.25rem' }}>💬 {t('advice.title')}</h2>
        <p className="small muted" style={{ margin: 0 }}>{t('advice.intro')}</p>
      </div>
      {!ai && aiAvailable !== null && <p className="small callout callout-plum" style={{ margin: 0 }}>{t('advice.offline')}</p>}
      <div className="row" style={{ gap: 6 }}>
        {QUESTIONS.map((n) => (
          <button key={n} type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => ask(t(`advice.q${n}`), n)}>{t(`advice.q${n}`)}</button>
        ))}
      </div>
      {messages.length > 0 && (
        <ol className="chat" ref={listRef} aria-live="polite">
          {messages.map((m, i) => (
            <li key={i} className={`bubble bubble-${m.role}`}>
              <span className="sr-only">{m.role === 'user' ? t('advice.you') : t('advice.helper')}: </span>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.content}</p>
              {m.role === 'assistant' && (
                <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                  <span className="small muted">{m.builtIn ? t('advice.builtIn') : ''}</span>
                  <ReadAloud text={m.content} />
                </div>
              )}
            </li>
          ))}
          {busy && <li className="bubble bubble-assistant muted"><span className="spinner" aria-hidden="true" /> {t('advice.thinking')}</li>}
        </ol>
      )}
      {failed && <p className="small callout callout-warn" role="alert" style={{ margin: 0 }}>{t('advice.failed')}</p>}
      {ai && (
        <form className="stack" onSubmit={submit}>
          <label htmlFor="advice-q" className="sr-only">{t('advice.placeholder')}</label>
          <div className="row" style={{ alignItems: 'stretch' }}>
            <textarea id="advice-q" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('advice.placeholder')} maxLength={2000}
              style={{ minHeight: 64, flex: '1 1 260px' }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(draft); } }} />
            <button className="btn btn-primary" disabled={busy || !draft.trim()}>{t('advice.send')}</button>
          </div>
          <label className="row small" style={{ gap: 6 }}>
            <input type="checkbox" checked={shareContext} onChange={(e) => setShareContext(e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--plum)' }} />
            {t('advice.shareContext')}
          </label>
        </form>
      )}
      {messages.length > 0 && <div><button className="btn btn-ghost btn-small" onClick={() => { setMessages([]); setFailed(false); }}>{t('advice.clear')}</button></div>}
    </section>
  );
}
