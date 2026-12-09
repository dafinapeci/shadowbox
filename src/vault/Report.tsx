// Create the PDF report and the evidence file others can verify.
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import type { Audience } from '../lib/report';
import { keyFingerprint } from '../lib/crypto';
import type { Tab } from './VaultApp';
import { SharePanel } from '../components/SharePanel';
import { ItemPicker } from '../components/ItemPicker';

const AUDIENCES: Audience[] = ['police', 'school', 'lawyer', 'platform', 'self'];

export function Report({ go }: { go: (t: Tab) => void }) {
  const { t, formatDate } = useI18n();
  const { items, session, aliases } = useVault();
  const [audience, setAudience] = useState<Audience>('police');
  const [name, setName] = useState('');
  const [includeContent, setIncludeContent] = useState(true);
  const [useRedacted, setUseRedacted] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(items.map((i) => i.id)));
  const chosen = items.filter((i) => selected.has(i.id));
  const anyRedacted = items.some((i) => i.redacted);
  const [busy, setBusy] = useState(false);
  const [fp, setFp] = useState('');
  const verifyUrl = `${location.origin}/verify`;
  const stamp = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    if (session) keyFingerprint(session.publicJwk).then(setFp);
  }, [session]);

  if (!session) return null;
  if (items.length === 0) {
    return (
      <div className="stack">
        <div className="page-head"><h1>{t('report.title')}</h1><p>{t('report.intro')}</p></div>
        <div className="card stack"><p>{t('report.empty')}</p><div><button className="btn btn-primary" onClick={() => go('analyze')}>{t('evidence.addFirst')}</button></div></div>
      </div>
    );
  }

  async function pdf() {
    setBusy(true);
    try {
      const { buildReportPdf, download } = await import('../lib/report');
      const bytes = await buildReportPdf(chosen, { audience, name, includeContent, useRedacted, aliases, verifyUrl, keyFingerprint: fp, t, formatDate });
      download(bytes, `report-${stamp}.pdf`, 'application/pdf');
    } finally {
      setBusy(false);
    }
  }

  async function json() {
    const [{ buildBundle, bundleToText }, { download }] = await Promise.all([import('../lib/bundle'), import('../lib/report')]);
    const bundle = await buildBundle(items, session!.publicJwk, includeContent, selected);
    download(bundleToText(bundle), `evidence-${stamp}.json`, 'application/json');
  }

  return (
    <div className="stack">
      <div className="page-head"><h1>{t('report.title')}</h1><p>{t('report.intro')}</p></div>
      <div className="card stack">
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>{t('report.audience')}</legend>
          <div className="segmented">
            {AUDIENCES.map((a) => (
              <label key={a}>
                <input type="radio" name="aud" checked={audience === a} onChange={() => setAudience(a)} />
                <span>{t(`report.audience.${a}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor="rep-name">{t('report.name', { optional: t('common.optional') })}</label>
          <input id="rep-name" type="text" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
          <span className="help">{t('report.nameHelp')}</span>
        </div>
        <label className="choice">
          <input type="checkbox" checked={includeContent} onChange={(e) => setIncludeContent(e.target.checked)} />
          <span><strong>{t('report.includeContent')}</strong><span className="small muted">{t('report.includeContentHelp')}</span></span>
        </label>
        <ItemPicker items={items} selected={selected} onChange={setSelected} />
        {anyRedacted && includeContent && (
          <label className="choice">
            <input type="checkbox" checked={useRedacted} onChange={(e) => setUseRedacted(e.target.checked)} />
            <span><strong>{t('report.useRedacted')}</strong><span className="small muted">{t('report.useRedactedHelp')}</span></span>
          </label>
        )}
        <div className="row">
          <button className="btn btn-primary" onClick={pdf} disabled={busy || chosen.length === 0}>{busy ? t('report.building') : `⬇ ${t('report.downloadPdf')}`}</button>
          <button className="btn btn-ghost" onClick={json}>⬇ {t('report.downloadJson')}</button>
        </div>
        <p className="callout callout-warn small" style={{ margin: 0 }}>{t('report.downloadWarning')}</p>
      </div>
      <SharePanel includeContent={includeContent} selected={selected} />
      <section className="card">
        <h3>{t('report.howToVerify')}</h3>
        <p>{t('report.howToVerifyBody', { url: verifyUrl })}</p>
        <p className="small muted" style={{ margin: 0 }}>{t('pdf.key', { fp })}</p>
      </section>
    </div>
  );
}
