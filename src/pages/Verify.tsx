// Public verifier: checks an evidence file entirely in the browser.
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useI18n } from '../i18n';
import type { Key } from '../i18n/en';
import { bundleSchema, matchFile, verifyBundle, type BundleReport, type CheckStatus } from '../lib/bundle';
import { dataUrl } from '../lib/image';
import { PublicHeader } from '../components/PublicHeader';
import { isSharePackage, openSharePackage, WrongShareCodeError, type SharePackage } from '../lib/share';

let rootsPromise: Promise<string[]> | undefined;
function trustedRoots(): Promise<string[]> {
  rootsPromise ??= Promise.all(
    ['/tsa/digicert-ca.pem', '/tsa/freetsa-ca.pem'].map((u) => fetch(u).then((r) => r.text())),
  );
  return rootsPromise;
}

const CHECKS = ['content', 'file', 'seal', 'signature', 'chain', 'timestamp'] as const;

function Status({ s }: { s: CheckStatus }) {
  const { t } = useI18n();
  const icon = s === 'pass' ? '✓' : s === 'fail' ? '✗' : s === 'warn' ? '!' : '–';
  return <span className={`status status-${s}`}>{icon} {t(`verify.status.${s}`)}</span>;
}

function Drop({ onFile, label, sub }: { onFile: (f: File) => void; label: string; sub: string }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  }
  return (
    <div
      className={`dropzone ${over ? 'over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      onClick={() => input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
    >
      <p style={{ fontWeight: 600, margin: 0 }}>{label}</p>
      <p className="small muted" style={{ margin: 0 }}>{sub}</p>
      <input ref={input} type="file" className="sr-only" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
    </div>
  );
}

export function Verify() {
  const { t, formatDate } = useI18n();
  const [report, setReport] = useState<BundleReport | null>(null);
  const [raw, setRaw] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [fileResult, setFileResult] = useState<string | null>(null);
  const [locked, setLocked] = useState<SharePackage | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');

  async function unlock() {
    if (!locked) return;
    setBusy(true);
    setCodeError('');
    try {
      const opened = await openSharePackage(locked, code);
      setLocked(null);
      setCode('');
      await check(opened);
    } catch (e) {
      setBusy(false);
      setCodeError(e instanceof WrongShareCodeError ? t('verify.wrongCode') : String(e));
    }
  }

  useEffect(() => {
    document.title = `${t('verify.title')} · ${t('app.name')}`;
    return () => { document.title = 'Sprout'; };
  }, [t]);

  async function check(data: unknown) {
    setBusy(true);
    setFileResult(null);
    setRaw(data);
    setReport(await verifyBundle(data, await trustedRoots()));
    setBusy(false);
  }

  async function onBundleFile(f: File) {
    try {
      const data = JSON.parse(await f.text());
      if (isSharePackage(data)) {
        setReport(null);
        setLocked(data);
        return;
      }
      await check(data);
    } catch {
      setReport({ ok: false, formatOk: false, items: [] });
    }
  }

  async function onSample(name: 'intact' | 'tampered') {
    const res = await fetch(`/samples/${name}.json`);
    await check(await res.json());
  }

  async function onOriginal(f: File) {
    const parsed = bundleSchema.safeParse(raw);
    if (!parsed.success) return;
    if (!parsed.data.includesContent) return setFileResult(t('verify.fileNeedsContent'));
    const idx = await matchFile(parsed.data, new Uint8Array(await f.arrayBuffer()));
    setFileResult(idx === undefined ? t('verify.fileNoMatch') : t('verify.fileMatch', { n: idx + 1 }));
  }

  return (
    <div>
      <PublicHeader />
      <main className="wrap stack" style={{ padding: '28px 20px 60px' }}>
        <div className="page-head">
          <h1>{t('verify.title')}</h1>
          <p>{t('verify.intro')}</p>
        </div>

        {locked && !busy && (
          <form className="card stack" onSubmit={(e) => { e.preventDefault(); unlock(); }}>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>🔐 {t('verify.locked')}</h2>
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="share-code">{t('verify.lockedHelp')}</label>
              <input id="share-code" type="text" className="mono" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" autoFocus />
            </div>
            {codeError && <p className="error-text" role="alert" style={{ margin: 0 }}>{codeError}</p>}
            <div className="row">
              <button className="btn btn-primary" disabled={code.replace(/[^a-z0-9]/gi, '').length < 12}>{t('verify.unlock')}</button>
              <button type="button" className="btn btn-ghost" onClick={() => { setLocked(null); setCode(''); setCodeError(''); }}>{t('common.cancel')}</button>
            </div>
          </form>
        )}

        {!report && !busy && !locked && (
          <>
            <Drop onFile={onBundleFile} label={t('verify.drop')} sub={t('verify.choose')} />
            <div className="row">
              <span className="muted">{t('verify.samples')}</span>
              <button className="btn btn-ghost btn-small" onClick={() => onSample('intact')}>{t('verify.sampleIntact')}</button>
              <button className="btn btn-ghost btn-small" onClick={() => onSample('tampered')}>{t('verify.sampleTampered')}</button>
            </div>
          </>
        )}

        {busy && <p role="status"><span className="spinner" aria-hidden="true" /> {t('verify.checking')}</p>}

        {report && !busy && (
          <div className="stack" aria-live="polite">
            {!report.formatOk ? (
              <div className="verdict verdict-bad"><p className="big">✗</p><p style={{ margin: 0 }}>{t('verify.badFormat')}</p></div>
            ) : (
              <>
                <div className={`verdict ${report.ok ? 'verdict-ok' : 'verdict-bad'}`}>
                  <p className="big">{report.ok ? `✓ ${t('verify.intact')}` : `✗ ${t('verify.broken')}`}</p>
                  <div>
                    <p style={{ margin: 0, fontWeight: 600 }}>{report.ok ? t('verify.intactBody') : t('verify.brokenBody')}</p>
                    <p className="small" style={{ margin: 0 }}>{t('verify.summary', { n: report.items.length, fp: report.keyFingerprint ?? '' })}</p>
                  </div>
                </div>
                {report.items.length > 0 && report.items.every((i) => !i.item.content) && <p className="callout callout-plum small">{t('verify.contentWithheld')}</p>}
                {report.items.some((i) => i.item.content) && report.items.some((i) => !i.item.content) && <p className="callout callout-plum small">{t('verify.someWithheld')}</p>}
                <ol style={{ listStyle: 'none', padding: 0, margin: 0 }} className="stack">
                  {report.items.map((r) => {
                    const bad = r.problems.some((p) => p !== 'verify.problem.tsMissing');
                    const c = r.item.content;
                    return (
                      <li key={r.index} className={`card card-tight ${bad ? 'item-bad' : ''}`}>
                        <strong>{t('verify.item', { n: r.index + 1, time: formatDate(r.savedAt) })}</strong>
                        {c && (
                          <div className="small muted">
                            {formatDate(c.occurredAt)} · {t(`platform.${c.platform}` as Key)}{c.sender ? ` · ${c.sender}` : ''}
                          </div>
                        )}
                        {c?.text && <p className="item-text">{c.text}</p>}
                        {r.item.file && r.item.file.mime.startsWith('image/') && (
                          <img className="item-thumb" style={{ maxHeight: 160 }} src={dataUrl(r.item.file.mime, r.item.file.dataB64)} alt={r.item.file.name} />
                        )}
                        <ul className="checks">
                          {CHECKS.filter((k) => k !== 'file' || r.file !== 'skip').map((k) => (
                            <li key={k}><span>{t(`verify.check.${k}`)}</span><Status s={r[k]} /></li>
                          ))}
                        </ul>
                        {r.timestampTime && r.timestamp === 'pass' && (
                          <p className="small" style={{ margin: '8px 0 0', color: 'var(--ok)' }}>🔒 {r.coveredBy !== undefined
                            ? t('verify.coveredBy', { time: formatDate(r.timestampTime), n: r.coveredBy + 1 })
                            : t('verify.timestampAt', { time: formatDate(r.timestampTime), tsa: r.timestampAuthority ?? '' })}</p>
                        )}
                        {r.problems.length > 0 && (
                          <ul className="small" style={{ margin: '8px 0 0', paddingLeft: '1.1rem', color: bad ? 'var(--bad)' : 'var(--warn)' }}>
                            {r.problems.map((p) => <li key={p}>{t(p as Key)}</li>)}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <section className="card stack">
                  <h2 style={{ fontSize: '1.2rem' }}>{t('verify.fileTitle')}</h2>
                  <p className="muted" style={{ margin: 0 }}>{t('verify.fileIntro')}</p>
                  <Drop onFile={onOriginal} label={t('verify.dropOriginal')} sub={t('verify.choose')} />
                  {fileResult && <p className="callout callout-plum" role="status" style={{ margin: 0 }}>{fileResult}</p>}
                </section>
              </>
            )}
            <div><button className="btn btn-ghost" onClick={() => { setReport(null); setRaw(null); }}>{t('verify.another')}</button></div>
          </div>
        )}
      </main>
    </div>
  );
}
