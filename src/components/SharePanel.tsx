// Report screen: make a locked copy of the evidence file to send to someone helping her.
import { useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { download } from '../lib/download';

export function SharePanel({ includeContent, selected }: { includeContent: boolean; selected?: Set<string> }) {
  const { t } = useI18n();
  const { items, session } = useVault();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ code: string; file: File } | null>(null);
  const [copied, setCopied] = useState(false);
  const verifyUrl = `${location.origin}/verify`;

  async function create() {
    if (!session) return;
    setBusy(true);
    setCopied(false);
    const [{ buildBundle }, share] = await Promise.all([import('../lib/bundle'), import('../lib/share')]);
    const code = share.generateShareCode();
    const pkg = await share.createSharePackage(await buildBundle(items, session.publicJwk, includeContent, selected), code);
    const name = `evidence-locked-${new Date().toISOString().slice(0, 10)}.json`;
    setResult({ code, file: new File([JSON.stringify(pkg)], name, { type: 'application/json' }) });
    setBusy(false);
  }

  const canShare = result && typeof navigator.canShare === 'function' && navigator.canShare({ files: [result.file] });

  return (
    <section className="card stack">
      <h3 style={{ margin: 0 }}>🔐 {t('share.title')}</h3>
      <p className="small muted" style={{ margin: 0 }}>{t('share.help')}</p>
      {!result ? (
        <div><button className="btn btn-primary" disabled={busy || items.length === 0} onClick={create}>{busy ? t('share.creating') : t('share.create')}</button></div>
      ) : (
        <>
          <div className="share-code" aria-live="polite">
            <span className="small muted">{t('share.code')}</span>
            <strong className="mono">{result.code}</strong>
            <button className="btn btn-ghost btn-small" onClick={async () => { await navigator.clipboard.writeText(result.code).catch(() => undefined); setCopied(true); }}>
              {copied ? `✓ ${t('share.copied')}` : t('share.copyCode')}
            </button>
          </div>
          <p className="small" style={{ margin: 0 }}>{t('share.codeHelp', { url: verifyUrl })}</p>
          <div className="row">
            <button className="btn btn-primary" onClick={async () => download(await result.file.text(), result.file.name, 'application/json')}>⬇ {t('share.download')}</button>
            {canShare && <button className="btn btn-ghost" onClick={() => navigator.share({ files: [result.file], title: result.file.name }).catch(() => undefined)}>↗ {t('share.share')}</button>}
          </div>
        </>
      )}
    </section>
  );
}
