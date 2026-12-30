// Shown the first time a space is opened: what each section is for, in four lines.
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { getSecure, setSecure } from '../lib/securePrefs';
import { GUIDE_SEEN } from '../lib/vault';
import type { Tab } from '../vault/VaultApp';

const STEPS: Array<{ icon: string; tab: Tab }> = [
  { icon: '🔍', tab: 'analyze' },
  { icon: '🔒', tab: 'evidence' },
  { icon: '📈', tab: 'radar' },
  { icon: '🆘', tab: 'help' },
];

export function WelcomeGuide({ go }: { go: (t: Tab) => void }) {
  const { t } = useI18n();
  const { session } = useVault();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (session) getSecure(session, GUIDE_SEEN, false).then((seen) => setShow(!seen));
  }, [session]);

  if (!show || !session) return null;
  const close = async () => {
    setShow(false);
    await setSecure(session, GUIDE_SEEN, true);
  };

  return (
    <section className="card stack guide" aria-labelledby="guide-h">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 id="guide-h" style={{ fontSize: '1.25rem', margin: 0 }}>{t('guide.title')}</h2>
        <button className="btn btn-ghost btn-small" onClick={close} aria-label={t('common.close')}>✕</button>
      </div>
      <ol className="guide-steps">
        {STEPS.map((s, i) => (
          <li key={s.tab}>
            <button type="button" onClick={() => go(s.tab)}>
              <span className="feature-icon" aria-hidden="true">{s.icon}</span>
              <span><strong>{t(`guide.s${i + 1}Title` as 'guide.s1Title')}</strong><span className="small muted">{t(`guide.s${i + 1}` as 'guide.s1')}</span></span>
            </button>
          </li>
        ))}
      </ol>
      <p className="small muted" style={{ margin: 0 }}>{t('guide.leave')}</p>
      <div><button className="btn btn-primary btn-small" onClick={close}>{t('guide.done')}</button></div>
    </section>
  );
}
