// The sealed evidence, in the order it happened.
import { useMemo, useState } from 'react';
import { filterEvidence, isFiltered, NO_FILTER, type EvidenceFilter } from '../lib/filter';
import type { Key } from '../i18n/en';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { usePrefs } from '../state/prefs';
import { deleteItem } from '../lib/vault';
import { dataUrl } from '../lib/image';
import { getAnalysis } from '../lib/analyzeClient';
import { tsaLabel } from '../lib/seal';
import type { EvidenceItem, TimestampToken } from '../lib/types';
import { timestampCover } from '../lib/coverage';
import { AnalysisCard, SeverityChip } from '../components/AnalysisCard';
import { ReportHelper } from '../components/ReportHelper';
import { ActionChips, CaseActions } from '../components/CaseActions';
import { Redactor } from '../components/Redactor';
import type { Tab } from './VaultApp';

function ItemCard({ item, go, cover }: { item: EvidenceItem; go: (t: Tab) => void; cover?: { index: number; ts: TimestampToken } }) {
  const { t, locale, formatDate } = useI18n();
  const { session, upsert, refresh, aiAvailable } = useVault();
  const { countryInfo } = usePrefs();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [redacting, setRedacting] = useState(false);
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
    try {
      await upsert({ ...item, analysis: out.analysis });
      setOpen(true);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!session || !confirm(t('evidence.deleteConfirm'))) return;
    await deleteItem(session, item.id);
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
          <ActionChips item={item} />
          {item.redacted && <span className="chip chip-outline">⬛ {t('redact.has')}</span>}
        </div>
        {c.text && <p className="item-text">{c.text}</p>}
        {c.url && <p className="small" style={{ wordBreak: 'break-all' }}>{t('evidence.link')}: <a href={c.url} target="_blank" rel="noreferrer noopener">{c.url}</a></p>}
        {item.file && (item.file.mime.startsWith('image/')
          ? <img className="item-thumb" src={dataUrl(item.file.mime, item.file.dataB64)} alt={item.file.name} />
          : <p className="small">📄 {item.file.name}</p>)}
        <div className={`seal-line ${ts || cover ? '' : 'pending'}`}>
          <span aria-hidden="true">{ts || cover ? '🔒' : '⏳'}</span>
          {ts
            ? t('evidence.timestamped', { tsa: tsaLabel(ts.tsa), time: formatDate(ts.genTime) })
            : cover
              ? t('evidence.covered', { n: cover.index + 1, time: formatDate(cover.ts.genTime) })
              : `${t('evidence.sealed')} · ${t('evidence.pending')}`}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn btn-ghost btn-small" aria-expanded={open} aria-controls={detailsId} onClick={() => setOpen(!open)}>
            {open ? t('evidence.showLess') : t('evidence.showMore')}
          </button>
          {!a && (c.text || c.url || aiAvailable) && <button className="btn btn-primary btn-small" disabled={busy} onClick={explain}>{busy ? t('analyze.step.reading') : t('evidence.analyze')}</button>}
        </div>
        {open && (
          <div id={detailsId} className="stack" style={{ marginTop: 12 }}>
            {a && <AnalysisCard analysis={a} onHelp={() => go('help')} />}
            <ReportHelper item={item} />
            <CaseActions item={item} />
            {item.file?.mime.startsWith('image/') && (redacting
              ? <Redactor item={item} onClose={() => setRedacting(false)} />
              : (
                <div className="row">
                  <button className="btn btn-ghost btn-small" onClick={() => setRedacting(true)}>⬛ {t('redact.button')}</button>
                  {item.redacted && <button className="btn btn-ghost btn-small" onClick={() => upsert({ ...item, redacted: undefined })}>{t('redact.remove')}</button>}
                </div>
              ))}
            {item.redacted && !redacting && <img className="item-thumb" src={dataUrl(item.redacted.mime, item.redacted.dataB64)} alt={t('redact.has')} />}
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
  const pending = items.length && !items[items.length - 1]!.seal.timestamp ? 1 : 0;
  const [filter, setFilter] = useState<EvidenceFilter>(NO_FILTER);
  const ordered = useMemo(() => filterEvidence(items, filter), [items, filter]);
  const covers = useMemo(() => timestampCover(items), [items]);
  const platforms = useMemo(() => [...new Set(items.map((i) => i.content.platform))], [items]);
  const set = (p: Partial<EvidenceFilter>) => setFilter((f) => ({ ...f, ...p }));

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
          <div className="card card-tight filter-bar" role="search">
            <div className="field" style={{ flex: '2 1 220px' }}>
              <label htmlFor="ev-q" className="sr-only">{t('evidence.search')}</label>
              <input id="ev-q" type="search" value={filter.query} onChange={(e) => set({ query: e.target.value })} placeholder={t('evidence.searchPlaceholder')} />
            </div>
            <div className="field" style={{ flex: '1 1 150px' }}>
              <label htmlFor="ev-p" className="sr-only">{t('analyze.platform')}</label>
              <select id="ev-p" value={filter.platform} onChange={(e) => set({ platform: e.target.value as EvidenceFilter['platform'] })}>
                <option value="all">{t('evidence.allPlatforms')}</option>
                {platforms.map((p) => <option key={p} value={p}>{t(`platform.${p}` as Key)}</option>)}
              </select>
            </div>
            <div className="field" style={{ flex: '1 1 150px' }}>
              <label htmlFor="ev-s" className="sr-only">{t('evidence.sort')}</label>
              <select id="ev-s" value={filter.newestFirst ? 'new' : 'old'} onChange={(e) => set({ newestFirst: e.target.value === 'new' })}>
                <option value="old">{t('evidence.oldest')}</option>
                <option value="new">{t('evidence.newest')}</option>
              </select>
            </div>
            <label className="row small" style={{ gap: 6, flex: '1 1 100%' }}>
              <input type="checkbox" checked={filter.seriousOnly} onChange={(e) => set({ seriousOnly: e.target.checked })} style={{ width: 18, height: 18, accentColor: 'var(--plum)' }} />
              {t('evidence.seriousOnly')}
            </label>
          </div>
          {isFiltered(filter) && (
            <p className="row small muted" role="status">
              {t('evidence.showing', { n: ordered.length, total: items.length })}
              <button className="btn btn-ghost btn-small" onClick={() => setFilter({ ...NO_FILTER, newestFirst: filter.newestFirst })}>{t('evidence.clear')}</button>
            </p>
          )}
          {ordered.length === 0 ? (
            <p className="card">{t('evidence.noMatch')}</p>
          ) : (
            <ol className="timeline">
              {ordered.map((item) => <ItemCard key={item.id} item={item} go={go} cover={covers.get(item.id)} />)}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
