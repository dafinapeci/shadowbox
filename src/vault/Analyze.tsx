// Add evidence: explain it (AI or on-device), seal it, timestamp it.
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { usePrefs } from '../state/prefs';
import { getAnalysis } from '../lib/analyzeClient';
import { fetchTimestamp, makeSeal, tsaLabel } from '../lib/seal';
import { randomId, sha256Hex } from '../lib/crypto';
import { toB64 } from '../lib/encoding';
import { downscaleForAi, formatBytes, readFileBytes } from '../lib/image';
import { PLATFORMS, type Analysis, type EvidenceContent, type EvidenceItem, type ItemKind, type Platform } from '../lib/types';
import { AnalysisCard } from '../components/AnalysisCard';
import { MinorGate } from '../components/MinorGate';
import { ReportHelper } from '../components/ReportHelper';
import { ChatImport } from '../components/ChatImport';
import type { Tab } from './VaultApp';
import { computeRadar, levelRank, type RadarLevel } from '../lib/radar';

type Step = 'reading' | 'sealing' | 'timestamp';

function localDateTimeValue(d = new Date()): string {
  const off = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export function Analyze({ go }: { go: (t: Tab) => void }) {
  const { t, locale, formatDate } = useI18n();
  const { session, items, upsert, aiAvailable, aliases } = useVault();
  const { countryInfo } = usePrefs();
  const [kind, setKind] = useState<ItemKind>('message');
  const [platform, setPlatform] = useState<Platform>('instagram');
  const [occurredAt, setOccurredAt] = useState(localDateTimeValue());
  const [sender, setSender] = useState('');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'ai' | 'local'>('ai');
  const [minorAnswer, setMinorAnswer] = useState<'yes' | 'no' | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ item: EvidenceItem; fellBack: boolean; roseTo?: RadarLevel } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);

  function takeImage(f: File | null | undefined) {
    if (!f || !f.type.startsWith('image/')) return;
    const named = f.name && f.name !== 'image.png' ? f : new File([f], `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`, { type: f.type });
    setKind('screenshot');
    setFile(named);
    setMinorAnswer(null);
    setError('');
  }

  // Paste a screenshot from the clipboard (Ctrl+V / long-press Paste) anywhere on this screen.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const img = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (img) {
        e.preventDefault();
        takeImage(img);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    takeImage([...e.dataTransfer.files].find((f) => f.type.startsWith('image/')));
  }

  const aiOff = aiAvailable === false;
  const useAi = mode === 'ai' && !aiOff;
  const needsGate = kind === 'screenshot' && file !== null && minorAnswer !== 'no';

  function reset() {
    setText(''); setUrl(''); setNote(''); setSender(''); setFile(null); setMinorAnswer(null);
    setOccurredAt(localDateTimeValue()); setSaved(null); setError('');
    if (fileInput.current) fileInput.current.value = '';
  }

  async function submit(e: FormEvent, explain: boolean) {
    e.preventDefault();
    if (!session) return;
    const hasContent = ((kind === 'message' || kind === 'note') && text.trim()) || (kind === 'screenshot' && file) || (kind === 'link' && url.trim());
    if (!hasContent) return setError(t('analyze.needContent'));
    // The on-device explainer reads text, not images: ask for the words rather than guess.
    if (explain && kind === 'screenshot' && !useAi && !text.trim()) return setError(t('analyze.needTextForLocal'));
    if (needsGate) return;
    setError('');

    let fileBytes: Uint8Array<ArrayBuffer> | undefined;
    if (kind === 'screenshot' && file) fileBytes = await readFileBytes(file);

    let analysis: Analysis | undefined;
    let fellBack = false;
    if (explain) {
      setStep('reading');
      const out = await getAnalysis(
        {
          text: kind === 'message' || kind === 'note' ? text : kind === 'link' ? [url, text].filter(Boolean).join('\n') : text || undefined,
          image: kind === 'screenshot' && file ? await downscaleForAi(file) : undefined,
          platform,
          kind,
          context: note || undefined,
        },
        useAi, locale, t, countryInfo.emergency,
      );
      analysis = out.analysis;
      fellBack = out.fellBack;
    }

    setStep('sealing');
    const content: EvidenceContent = {
      kind,
      platform,
      occurredAt: new Date(occurredAt).toISOString(),
      ...(sender.trim() ? { sender: sender.trim() } : {}),
      ...(text.trim() ? { text: text.trim() } : {}),
      ...(url.trim() ? { url: url.trim() } : {}),
      ...(fileBytes ? { fileHash: await sha256Hex(fileBytes) } : {}),
    };
    const last = items[items.length - 1];
    const seal = await makeSeal(content, last?.seal, session.privateJwk);
    const item: EvidenceItem = {
      id: randomId(),
      content,
      seal,
      ...(fileBytes && file ? { file: { name: file.name, mime: file.type || 'image/png', dataB64: toB64(fileBytes) } } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(analysis ? { analysis } : {}),
    };
    try {
      await upsert(item);
    } catch {
      // The warning at the top says why. What she typed stays in the form.
      setStep(null);
      window.scrollTo(0, 0);
      return;
    }

    setStep('timestamp');
    const ts = await fetchTimestamp(seal.sealHash);
    const final = ts ? { ...item, seal: { ...seal, timestamp: ts } } : item;
    // The item itself is saved. A missing timestamp is added the next time she opens the space.
    if (ts) await upsert(final).catch(() => {});
    setStep(null);
    // Did this item make the escalation radar worse?
    const before = computeRadar(items, undefined, aliases);
    const after = computeRadar([...items, final], undefined, aliases);
    const rose = after.enough && levelRank(after.level) > levelRank(before.enough ? before.level : 'calm') && levelRank(after.level) >= levelRank('watch');
    setSaved({ item: final, fellBack, roseTo: rose ? after.level : undefined });
  }

  if (saved) {
    const ts = saved.item.seal.timestamp;
    return (
      <div className="stack">
        <div className="callout callout-ok" role="status">
          <strong>✓ {ts ? t('analyze.saved') : t('analyze.savedPending')}</strong>
          {ts && <div className="small">{t('evidence.timestamped', { tsa: tsaLabel(ts.tsa), time: formatDate(ts.genTime) })}</div>}
        </div>
        {saved.fellBack && <p className="callout callout-warn small">{t('analyze.aiFailed')}</p>}
        {saved.roseTo && (
          <div className={`callout ${levelRank(saved.roseTo) >= levelRank('rising') ? 'callout-danger' : 'callout-warn'}`} role="alert">
            <strong>{t('analyze.radarRose', { level: t(`radar.level.${saved.roseTo}`) })}</strong>
            <p style={{ margin: '4px 0 8px' }}>{t('analyze.radarRoseBody')}</p>
            <button className="btn btn-primary btn-small" onClick={() => go('radar')}>{t('analyze.openRadar')}</button>
          </div>
        )}
        {saved.item.analysis && <AnalysisCard analysis={saved.item.analysis} onHelp={() => go('help')} />}
        {saved.item.analysis?.isAbusive && <ReportHelper item={saved.item} />}
        <div className="row">
          <button className="btn btn-primary" onClick={reset}>{t('analyze.addAnother')}</button>
          <button className="btn btn-ghost" onClick={() => go('evidence')}>{t('analyze.viewEvidence')}</button>
        </div>
      </div>
    );
  }

  if (importing) {
    return (
      <div className="stack">
        <div><button className="btn btn-ghost btn-small" onClick={() => setImporting(false)}>← {t('common.back')}</button></div>
        <ChatImport onDone={() => go('evidence')} />
      </div>
    );
  }

  if (step) {
    const order: Step[] = ['reading', 'sealing', 'timestamp'];
    return (
      <div className="card" role="status" aria-live="polite">
        <ul className="progress-steps">
          {order.map((s) => {
            const idx = order.indexOf(s);
            const cur = order.indexOf(step);
            return (
              <li key={s} className={idx < cur ? 'done' : idx === cur ? 'active' : ''}>
                {idx < cur ? '✓' : idx === cur ? <span className="spinner" aria-hidden="true" /> : '○'} {t(`analyze.step.${s}`)}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <form
      className={`stack ${dragging ? 'drop-active' : ''}`}
      onSubmit={(e) => submit(e, true)}
      onDragOver={(e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={onDrop}
    >
      <div className="page-head">
        <h1>{t('analyze.title')}</h1>
        <p>{t('analyze.intro')}</p>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setImporting(true)}>📥 {t('import.open')}</button>
      </div>

      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 6 }}>{t('analyze.kind')}</legend>
        <div className="segmented">
          {(['message', 'screenshot', 'link', 'note'] as const).map((k) => (
            <label key={k}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); if (k === 'note') setPlatform('in_person'); else if (platform === 'in_person') setPlatform('instagram'); }} />
              <span>{t(`analyze.kind.${k}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="card stack">
        {kind === 'screenshot' && (
          <div className="field">
            <span className="label">{t('analyze.screenshot')}</span>
            <input ref={fileInput} id="shot" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only"
              onChange={(e) => takeImage(e.target.files?.[0])} />
            <div className="row">
              <label htmlFor="shot" className="btn btn-ghost" style={{ cursor: 'pointer' }}>📎 {t('analyze.chooseImage')}</label>
              {!file && <span className="small muted">{t('analyze.pasteHint')}</span>}
              {file && <span className="small muted">{t('analyze.imageChosen', { name: file.name, size: formatBytes(file.size) })}</span>}
            </div>
          </div>
        )}
        {kind === 'screenshot' && file && minorAnswer !== 'no' && (
          <MinorGate answer={minorAnswer} onAnswer={(a) => {
            setMinorAnswer(a);
            if (a === 'yes') { setFile(null); if (fileInput.current) fileInput.current.value = ''; }
          }} />
        )}
        {kind === 'link' && (
          <div className="field">
            <label htmlFor="url">{t('analyze.url')}</label>
            <input id="url" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
          </div>
        )}
        <div className="field">
          <label htmlFor="text">{kind === 'note' ? t('analyze.noteText') : kind === 'message' ? t('analyze.text') : kind === 'screenshot' && !useAi ? t('analyze.screenshotText') : `${t('analyze.text')} (${t('common.optional')})`}</label>
          <textarea id="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'note' ? t('analyze.noteTextPlaceholder') : t('analyze.textPlaceholder')} />
        </div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="platform">{t('analyze.platform')}</label>
            <select id="platform" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
              {PLATFORMS.map((p) => <option key={p} value={p}>{t(`platform.${p}`)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="when">{t('analyze.occurredAt')}</label>
            <input id="when" type="datetime-local" value={occurredAt} max={localDateTimeValue()} onChange={(e) => setOccurredAt(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="sender">{t('analyze.sender')}</label>
          <input id="sender" type="text" autoComplete="off" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="@" />
        </div>
        <div className="field">
          <label htmlFor="note">{t('analyze.note')}</label>
          <input id="note" type="text" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('analyze.notePlaceholder')} />
        </div>
      </div>

      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ marginBottom: 6 }}>{t('analyze.mode')}</legend>
        {aiOff ? (
          <p className="callout callout-plum small" style={{ margin: 0 }}>{t('analyze.mode.aiUnavailable')}</p>
        ) : (
          <div className="grid-2">
            <label className="choice">
              <input type="radio" name="mode" checked={mode === 'ai'} onChange={() => setMode('ai')} />
              <span><strong>{t('analyze.mode.ai')}</strong><span className="small muted">{t('analyze.mode.aiHelp')}</span></span>
            </label>
            <label className="choice">
              <input type="radio" name="mode" checked={mode === 'local'} onChange={() => setMode('local')} />
              <span><strong>{t('analyze.mode.local')}</strong><span className="small muted">{t('analyze.mode.localHelp')}</span></span>
            </label>
          </div>
        )}
      </fieldset>

      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="row">
        <button className="btn btn-primary" type="submit" disabled={needsGate}>{t('analyze.submit')}</button>
        <button className="btn btn-ghost" type="button" disabled={needsGate} onClick={(e) => submit(e, false)}>{t('analyze.saveOnly')}</button>
      </div>
    </form>
  );
}
