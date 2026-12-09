// Help lines for the person's country, global services and a short safety plan.
import { useI18n } from '../i18n';
import { usePrefs } from '../state/prefs';
import { COUNTRIES, GLOBAL_RESOURCES } from '../data/resources';
import { SosCard } from '../components/SosCard';
import { AdviceChat } from '../components/AdviceChat';
import type { Tab } from './VaultApp';

export function HelpContent() {
  const { t } = useI18n();
  const { country, countryInfo, set } = usePrefs();
  return (
    <div className="stack">
      <div className="field" style={{ maxWidth: 360 }}>
        <label htmlFor="country">{t('help.country')}</label>
        <select id="country" value={country} onChange={(e) => set({ country: e.target.value })}>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      <div className="callout callout-danger row" style={{ justifyContent: 'space-between' }}>
        <span><strong>{t('help.emergency')}</strong>: {countryInfo.emergency}</span>
        <a className="btn btn-danger btn-small" href={`tel:${countryInfo.emergency}`}>{t('help.call', { number: countryInfo.emergency })}</a>
      </div>
      {countryInfo.resources.length > 0 && (
        <ul className="grid-2" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {countryInfo.resources.map((r) => (
            <li key={r.name} className="card card-tight stack">
              <div>
                <strong>{r.name}</strong>
                <p className="small muted" style={{ margin: 0 }}>{r.description}</p>
              </div>
              <div className="row" style={{ gap: 8 }}>
                {r.phone && <a className="btn btn-primary btn-small" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>{t('help.call', { number: r.phone })}</a>}
                {r.sms && <a className="btn btn-ghost btn-small" href={`sms:${r.sms.number}${r.sms.body ? `?body=${encodeURIComponent(r.sms.body)}` : ''}`}>{t('help.text', { number: r.sms.number })}</a>}
                {r.url && <a className="btn btn-ghost btn-small" href={r.url} target="_blank" rel="noreferrer noopener">{t('help.website')}</a>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="small muted">{t('help.verifyNote')}</p>
      <section className="card">
        <h3>{t('help.everywhere')}</h3>
        <ul style={{ paddingLeft: '1.2rem', margin: 0 }}>
          {GLOBAL_RESOURCES.map((g) => (
            <li key={g.key} style={{ marginBottom: 6 }}><a href={g.url} target="_blank" rel="noreferrer noopener">{t(g.key)}</a></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function Help({ go }: { go?: (t: Tab) => void }) {
  const { t } = useI18n();
  return (
    <div className="stack">
      <div className="page-head"><h1>{t('help.title')}</h1><p>{t('help.intro')}</p></div>
      <SosCard onSetUp={go ? () => go('settings') : undefined} />
      <HelpContent />
      <AdviceChat />
      <section className="card" id="safety-plan">
        <h2 style={{ fontSize: '1.25rem' }}>{t('help.planTitle')}</h2>
        <ol style={{ paddingLeft: '1.3rem', margin: 0 }}>
          {(['help.plan1', 'help.plan2', 'help.plan3', 'help.plan4', 'help.plan5', 'help.plan6'] as const).map((k) => (
            <li key={k} style={{ marginBottom: 6 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                <input type="checkbox" style={{ marginTop: 5, width: 18, height: 18, accentColor: 'var(--plum)' }} />
                <span>{t(k)}</span>
              </label>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
