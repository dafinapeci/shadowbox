// The sealed evidence, in the order it happened.
import { useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { usePrefs } from '../state/prefs';
import { deleteItem } from '../lib/vault';
import { dataUrl } from '../lib/image';
import { getAnalysis } from '../lib/analyzeClient';
import { tsaLabel } from '../lib/seal';
import type { EvidenceItem } from '../lib/types';
import { AnalysisCard, SeverityChip } from '../components/AnalysisCard';
import type { Tab } from './VaultApp';

function ItemCard({ item, go }: { item: EvidenceItem; go: (t: Tab) => void }) {
  const { t, locale, formatDate } = useI18n();
  const { upsert, refresh, aiAvailable } = useVault();
  const { countryInfo } = usePrefs();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = item.content;
  const a = item.analysis;
  const ts = item.seal.timestamp;
  const detailsId = `details-${item.id}`;

  async function explain() {
    setBusy(true);
    const out = await getAnalysis(
      { text: [c.text, c.url].filter(Boolean).join('\n') || undefined, platform: c.platform, context: item.note,
        image: item.file && aiAvailable ? { mime: item.file.mime, dataB64: item.file.dataB64 } : undefined },
      Boolean(aiAvailable), locale, t, countryInfo.emergency,
    );
    await upsert({ ...item, analysis: out.analysis });
    setBusy(false);
    setOpen(true);
  }

  async function remove() {
    if (!confirm(t('evidence.deleteConfirm'))) return;
    await deleteItem(item.id);
    await refresh();
  }

  return (
    <li>
      <span className={`dot sev-${a?.severity ?? 0}`} aria-hidden="true" />
      <article className="card card-tight">
        <div className="item-meta">
          <strong style={{ color: 'var(--ink)' }}>{formatDate(c.occurredAt)}</strong>
          <span>{t('platform.' + c.platform as 'platform.other')}</span>
          {c.sender && <span>{t('evidence.from', { sender: c.sender })}</span>}
          <span className="muted">#{item.seal.record.index + 1}</span>
        </div>
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          {a ? <SeverityChip severity={a.severity} /> : <span className="chip chip-outline">{t('evidence.notAnalyzed')}</span>}
          {a?.categories.slice(0, 3).map((cat) => <span key={cat} className="chip chip-outline">{t(`cat.${cat}`)}</span>)}
          {a?.urgent && <span className="chip sev-5">⚠ {t('result.urgentTitle')}</span>}
        </div>
        {c.text && <p className="item-text">{c.text}</p>}
        {c.url && <p className="small" style={{ wordBreak: 'break-all' }}>{t('evidence.link')}: <a href={c.url} target="_blank" rel="noreferrer noopener">{c.url}</a></p>}
        {item.file && <img className="item-thumb" src={dataUrl(item.file.mime, item.file.dataB64)} alt={item.file.name} />}
        <div className={`seal-line ${ts ? '' : 'pending'}`}>
          <span aria-hidden="true">{ts ? '🔒' : '⏳'}</span>
          {ts ? t('evidence.timestamped', { tsa: tsaLabel(ts.tsa), time: formatDate(ts.genTime) }) : `${t('evidence.sealed')} · ${t('evidence.pending')}`}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn btn-ghost btn-small" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)}>
            {open ? t('evidence.showLess') : t('evidence.showMore')}
          </button>
          {!a && <button className="btn btn-primary btn-small" disabled={busy} onClick={explain}>{busy ? t('analyze.step.reading') : t('evidence.analyze')}</button>}
        </div>
        {open && (
          <div id={detailsId} className="stack" style={{ marginTop: 12 }}>
            {a && <AnalysisCard analysis={a} onHelp={() => go('help')} />}
            {item.note && (
              <div><h3>{t('evidence.note')}</h3><p>{item.note}</p></div>
            )}
            <div>
              <h3>{t('evidence.fingerprint')}</h3>
              <p className="mono">{item.seal.sealHash}</p>
              <p className="small muted">{t('evidence.sealed')} {formatDate(item.seal.record.savedAt)}</p>
            </div>
            <div><button className="btn btn-ghost btn-small" style={{ color: 'var(--bad)' }} onClick={remove}>{t('evidence.delete')}</button></div>
          </div>
        )}
      </article>
    </li>
  );
}

export function Evidence({ go }: { go: (t: Tab) => void }) {
  const { t } = useI18n();
  const { items, stampMissing } = useVault();
  const [stamping, setStamping] = useState(false);
  const pending = items.filter((i) => !i.seal.timestamp).length;
  const ordered = [...items].sort((a, b) => a.content.occurredAt.localeCompare(b.content.occurredAt));

  return (
    <div>
      <div className="page-head">
        <h1>{t('evidence.title')}</h1>
        <p>{t('evidence.intro')}</p>
      </div>
      {items.length === 0 ? (
        <div className="card stack">
          <p>{t('evidence.empty')}</p>
          <div><button className="btn btn-primary" onClick={() => go('analyze')}>{t('evidence.addFirst')}</button></div>
        </div>
      ) : (
        <>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <span className="muted">{t('evidence.count', { n: items.length })}</span>
            {pending > 0 && (
              <button className="btn btn-ghost btn-small" disabled={stamping} onClick={async () => { setStamping(true); await stampMissing(); setStamping(false); }}>
                {stamping ? t('evidence.retrying') : `${t('evidence.retry')} (${pending})`}
              </button>
            )}
          </div>
          <ol className="timeline">
            {ordered.map((item) => <ItemCard key={item.id} item={item} go={go} />)}
          </ol>
        </>
      )}
    </div>
  );
}
