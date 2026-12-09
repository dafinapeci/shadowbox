// Link accounts that belong to the same person, so the radar and reports see one harasser, not many.
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { accountKey, link, people, unlink } from '../lib/aliases';

export function AccountsCard() {
  const { t } = useI18n();
  const { items, aliases, saveAliases } = useVault();
  const [picked, setPicked] = useState<string[]>([]);
  const [label, setLabel] = useState('');
  const groups = useMemo(() => people(items.map((i) => i.content.sender), aliases), [items, aliases]);
  const accounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of items) if (i.content.sender?.trim()) counts.set(i.content.sender.trim(), (counts.get(i.content.sender.trim()) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);

  if (accounts.length < 2) return null;
  const linked = groups.filter((g) => g.accounts.length > 1);
  const unlinked = accounts.filter(([a]) => !aliases[accountKey(a)]);

  async function save() {
    if (picked.length < 2 || !label.trim()) return;
    await saveAliases(link(aliases, picked, label));
    setPicked([]);
    setLabel('');
  }

  return (
    <section className="card stack" aria-labelledby="acc-h">
      <div>
        <h3 id="acc-h" style={{ margin: 0 }}>{t('accounts.title')}</h3>
        <p className="small muted" style={{ margin: 0 }}>{t('accounts.help')}</p>
      </div>
      {linked.map((g) => (
        <div key={g.person} className="callout callout-plum row" style={{ justifyContent: 'space-between' }}>
          <span><strong>{g.person}</strong>: {g.accounts.join(', ')} <span className="muted">({t('accounts.messages', { n: g.count })})</span></span>
          <button className="btn btn-ghost btn-small" onClick={() => saveAliases(unlink(aliases, g.person))}>{t('accounts.unlink')}</button>
        </div>
      ))}
      {unlinked.length >= 2 && (
        <>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="sr-only">{t('accounts.pick')}</legend>
            <div className="row" style={{ gap: 6 }}>
              {unlinked.map(([a, n]) => (
                <label key={a} className="chip chip-outline" style={{ cursor: 'pointer', padding: '0.3rem 0.7rem' }}>
                  <input type="checkbox" checked={picked.includes(a)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a] : p.filter((x) => x !== a)))} style={{ accentColor: 'var(--plum)' }} />
                  {a} ({n})
                </label>
              ))}
            </div>
          </fieldset>
          {picked.length >= 2 && (
            <form className="row" onSubmit={(e) => { e.preventDefault(); save(); }}>
              <label htmlFor="acc-label" className="sr-only">{t('accounts.label')}</label>
              <input id="acc-label" type="text" autoComplete="off" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('accounts.label')} style={{ maxWidth: 260 }} />
              <button className="btn btn-primary btn-small" disabled={!label.trim()}>{t('accounts.link', { n: picked.length })}</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
