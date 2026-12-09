// "What you have done": reported, blocked, police, told someone. Dated, editable, not sealed.
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { CASE_ACTIONS, type CaseAction, type EvidenceItem } from '../lib/types';

export function CaseActions({ item }: { item: EvidenceItem }) {
  const { t, formatDate } = useI18n();
  const { upsert } = useVault();
  const actions = item.actions ?? {};

  async function toggle(a: CaseAction, on: boolean) {
    const next = { ...actions };
    if (on) next[a] = new Date().toISOString();
    else delete next[a];
    await upsert({ ...item, actions: next });
  }

  return (
    <fieldset className="card card-tight" style={{ margin: 0 }}>
      <legend className="label" style={{ padding: '0 6px' }}>{t('action.title')}</legend>
      <div className="grid-2" style={{ gap: 6 }}>
        {CASE_ACTIONS.map((a) => (
          <label key={a} className="row small" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <input type="checkbox" checked={!!actions[a]} onChange={(e) => toggle(a, e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--plum)' }} />
            <span>
              {t(`action.${a}`)}
              {actions[a] && <span className="muted"> · {formatDate(actions[a]!, false)}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ActionChips({ item }: { item: EvidenceItem }) {
  const { t } = useI18n();
  const done = CASE_ACTIONS.filter((a) => item.actions?.[a]);
  if (!done.length) return null;
  return <>{done.map((a) => <span key={a} className="chip sev-1">✓ {t(`action.short.${a}`)}</span>)}</>;
}
