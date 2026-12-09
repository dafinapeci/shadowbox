// Choose which items appear in a report. The rest stay in the evidence file as fingerprints only.
import { useI18n } from '../i18n';
import type { Key } from '../i18n/en';
import type { EvidenceItem } from '../lib/types';
import { SeverityChip } from './AnalysisCard';

export function ItemPicker({ items, selected, onChange }: { items: EvidenceItem[]; selected: Set<string>; onChange: (s: Set<string>) => void }) {
  const { t, formatDate } = useI18n();
  const ordered = [...items].sort((a, b) => a.content.occurredAt.localeCompare(b.content.occurredAt));
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    onChange(next);
  };
  return (
    <details className="card card-tight">
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{t('report.pick', { n: selected.size, total: items.length })}</summary>
      <p className="small muted">{t('report.pickHelp')}</p>
      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onChange(new Set(items.map((i) => i.id)))}>{t('report.pickAll')}</button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onChange(new Set(items.filter((i) => (i.analysis?.severity ?? 0) >= 4).map((i) => i.id)))}>{t('report.pickSerious')}</button>
      </div>
      <ul className="pick-list">
        {ordered.map((i) => (
          <li key={i.id}>
            <label>
              <input type="checkbox" checked={selected.has(i.id)} onChange={(e) => toggle(i.id, e.target.checked)} />
              <span className="small muted">#{i.seal.record.index + 1} · {formatDate(i.content.occurredAt, false)}</span>
              <span className="small">{t(`platform.${i.content.platform}` as Key)}{i.content.sender ? ` · ${i.content.sender}` : ''}</span>
              {i.analysis && <SeverityChip severity={i.analysis.severity} />}
              <span className="small pick-text">{(i.content.text ?? i.content.url ?? i.file?.name ?? '').slice(0, 70)}</span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}
