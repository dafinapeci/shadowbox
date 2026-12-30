// Public landing page: explains Shadowbox and starts the demo or a real setup.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { createVault, DEFAULT_CODE_WORD, isUntouched } from '../lib/vault';
import { DEMO_PASSPHRASE, DEMO_SAFETY_PASSPHRASE, loadDemoCase } from '../lib/demo';
import { ConfirmErase, isConfirmed } from '../components/ConfirmErase';
import { PublicHeader } from '../components/PublicHeader';
import { HeroVisual } from '../components/HeroVisual';
import { Rich } from '../components/Rich';

const FEATURES = [
  ['🔍', 'ai'], ['🔒', 'seal'], ['📈', 'radar'], ['📥', 'import'], ['✅', 'report'],
  ['🔐', 'share'], ['🌱', 'safety'], ['🆘', 'help'], ['♿', 'access'],
] as const;

const STEP_ICONS = ['🔍', '🔒', '📈', '📄'];

export function Welcome() {
  const { t, locale } = useI18n();
  const { open, setScreen } = useVault();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);

  useEffect(() => {
    document.title = `${t('app.name')}: ${t('welcome.tagline')}`;
    return () => { document.title = 'Sprout'; };
  }, [t]);

  async function tryDemo() {
    // The demo erases both spaces, and the app cannot tell whether they hold anything.
    if (!isConfirmed(confirmText) && !(await isUntouched())) return setAsking(true);
    setProgress({ n: 0, total: 1 });
    setError('');
    try {
      const session = await createVault(DEMO_PASSPHRASE, { safety: DEMO_SAFETY_PASSPHRASE });
      await loadDemoCase(session, [], locale, (n, total) => setProgress({ n, total }), true);
      await open(session);
      navigate('/', { replace: true });
    } catch (e) {
      setError(String(e));
      setProgress(null);
    }
  }

  function start() {
    setScreen('unlock');
    navigate('/', { replace: true });
  }

  const steps = [1, 2, 3, 4] as const;

  return (
    <div>
      <PublicHeader />
      <main>
        <section className="hero">
          <div className="wrap hero-grid">
          <div className="stack">
            <h1>{t('app.name')}</h1>
            <p className="lead">{t('welcome.tagline')}</p>
            <div className="row">
              <button className="btn btn-primary" onClick={tryDemo} disabled={progress !== null || (asking && !isConfirmed(confirmText))}>
                {progress ? t('welcome.demoLoading', { n: progress.n, total: progress.total }) : `▶ ${t('welcome.tryDemo')}`}
              </button>
              <button className="btn btn-ghost" onClick={start}>{t('welcome.start')}</button>
            </div>
            {asking && !progress && <ConfirmErase text={t('welcome.demoErases')} value={confirmText} onChange={setConfirmText} />}
            {error && <p className="error-text" role="alert">{error}</p>}
            <p className="small muted">{t('welcome.tryDemoHelp', { pass: DEMO_PASSPHRASE })} · {t('welcome.codeWordReminder', { word: DEFAULT_CODE_WORD })}</p>
          </div>
          <HeroVisual />
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <div className="card tour">
              <h2>🧭 {t('tour.title')}</h2>
              <ol>
                {([1, 2, 3, 4, 5, 6] as const).map((n) => (
                  <li key={n}><Rich text={t(`tour.s${n}`, { word: DEFAULT_CODE_WORD, safety: DEMO_SAFETY_PASSPHRASE })} /></li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap grid-2">
            <div className="card">
              <h2>{t('welcome.problemTitle')}</h2>
              <p className="stat">38%</p>
              <p>{t('welcome.problem1')}</p>
              <p className="small muted">{t('welcome.problemSource')}</p>
            </div>
            <div className="card">
              <p style={{ marginTop: 8 }}>{t('welcome.problem2')}</p>
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>{t('welcome.howTitle')}</h2>
            <div className="steps" style={{ marginTop: 14 }}>
              {steps.map((n) => (
                <div className="card" key={n}>
                  <div className="feature-icon" aria-hidden="true">{STEP_ICONS[n - 1]}</div>
                  <h3>{t(`welcome.step${n}Title`)}</h3>
                  <p className="small" style={{ margin: 0 }}>{t(`welcome.step${n}`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap">
            <h2>{t('features.title')}</h2>
            <div className="features">
              {FEATURES.map(([icon, k]) => (
                <div className="card card-tight" key={k}>
                  <div className="feature-icon" aria-hidden="true">{icon}</div>
                  <h3 style={{ margin: '0 0 4px' }}>{t(`features.${k}`)}</h3>
                  <p className="small muted" style={{ margin: 0 }}>{t(`features.${k}Text`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section">
          <div className="wrap grid-2">
            <div className="card disguise-card">
              <h2>🌱 {t('welcome.disguiseTitle')}</h2>
              <p style={{ margin: 0 }}>{t('welcome.disguise')}</p>
            </div>
            <div className="card">
              <h2>{t('welcome.privacyTitle')}</h2>
              <ul style={{ paddingLeft: '1.2rem', margin: 0 }}>
                {(['welcome.privacy1', 'welcome.privacy2', 'welcome.privacy3', 'welcome.privacy4'] as const).map((k) => <li key={k}>{t(k)}</li>)}
              </ul>
            </div>
          </div>
        </section>
      </main>
      <footer className="footer">
        <div className="wrap row" style={{ justifyContent: 'space-between' }}>
          <span>{t('welcome.track')}</span>
          <Link to="/verify">{t('welcome.verify')}</Link>
        </div>
      </footer>
    </div>
  );
}
