// The private side: header with the quick exit, section tabs, and the sections.
// Sections are component state, not URLs, so browser history never reveals them.
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeRadar, levelRank } from '../lib/radar';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { Analyze } from './Analyze';
import { Evidence } from './Evidence';
import { Radar } from './Radar';
import { Report } from './Report';
import { Help } from './Help';
import { Settings } from './Settings';
import { WelcomeGuide } from '../components/WelcomeGuide';

export type Tab = 'analyze' | 'evidence' | 'radar' | 'report' | 'help' | 'settings';
const TABS: Tab[] = ['analyze', 'evidence', 'radar', 'report', 'help', 'settings'];

export function VaultApp() {
  const { t } = useI18n();
  const { lock, items, aliases, saveProblem, clearSaveProblem } = useVault();
  const radar = useMemo(() => computeRadar(items, undefined, aliases), [items, aliases]);
  const radarAlert = radar.enough && levelRank(radar.level) >= levelRank('rising');
  const [tab, setTab] = useState<Tab>(items.length > 0 ? 'evidence' : 'analyze');
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = 'Sprout';
  }, []);

  function go(next: Tab) {
    setTab(next);
    clearSaveProblem();
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  return (
    <div>
      <a className="skip-link" href="#vault-main">{t('nav.skip')}</a>
      <header className="vault-header">
        <div className="wrap">
          <span className="brand"><span className="brand-mark" aria-hidden="true" /><span className="name">{t('app.name')}</span></span>
          <button className="leave-btn" onClick={lock}>
            {t('nav.leave')}
            <small>{t('nav.leaveHint')}</small>
          </button>
        </div>
      </header>
      <nav className="tabs" aria-label={t('nav.main')}>
        <ul>
          {TABS.map((k) => (
            <li key={k}>
              <button aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>{t(`nav.${k}`)}
                {k === 'radar' && radarAlert && <span className={`tab-dot radar-${radar.level}`} role="img" aria-label={t(`radar.level.${radar.level}`)} />}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main id="vault-main" className="vault-main" ref={mainRef} tabIndex={-1} style={{ outline: 'none' }}>
        <div className="wrap">
          {saveProblem && <p className="callout callout-danger" role="alert">{t(`save.${saveProblem}`)}</p>}
          <WelcomeGuide go={go} />
          {tab === 'analyze' && <Analyze go={go} />}
          {tab === 'evidence' && <Evidence go={go} />}
          {tab === 'radar' && <Radar go={go} />}
          {tab === 'report' && <Report go={go} />}
          {tab === 'help' && <Help go={go} />}
          {tab === 'settings' && <Settings />}
        </div>
      </main>
    </div>
  );
}
