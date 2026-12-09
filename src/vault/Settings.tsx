// Display, language, code word, demo case, signing key and erase.
import { useEffect, useState } from 'react';
import { useI18n, LOCALES, type Locale } from '../i18n';
import { usePrefs, type TextSize } from '../state/prefs';
import { useVault } from '../state/vault';
import { setCodeWord, wipeVault } from '../lib/vault';
import { keyFingerprint } from '../lib/crypto';
import { loadDemoCase } from '../lib/demo';

export function Settings() {
  const { t, locale, setLocale } = useI18n();
  const prefs = usePrefs();
  const { session, lock, refresh, items } = useVault();
  const [word, setWord] = useState('');
  const [wordSaved, setWordSaved] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [fp, setFp] = useState('');
  const [demo, setDemo] = useState<{ n: number; total: number } | null>(null);

  useEffect(() => {
    if (session) keyFingerprint(session.publicJwk).then(setFp);
  }, [session]);

  async function addDemo() {
    if (!session) return;
    setDemo({ n: 0, total: 1 });
    await loadDemoCase(session, items, t, (n, total) => setDemo({ n, total }));
    await refresh();
    setDemo(null);
  }

  return (
    <div className="stack">
      <div className="page-head"><h1>{t('settings.title')}</h1></div>

      <section className="card stack">
        <h2 style={{ fontSize: '1.2rem' }}>{t('settings.display')}</h2>
        <div className="field" style={{ maxWidth: 280 }}>
          <label htmlFor="lang">{t('common.language')}</label>
          <select id="lang" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>{t('settings.textSize')}</legend>
          <div className="segmented">
            {(['normal', 'large', 'xlarge'] as TextSize[]).map((s) => (
              <label key={s}>
                <input type="radio" name="ts" checked={prefs.textSize === s} onChange={() => prefs.set({ textSize: s })} />
                <span>{t(`settings.textSize.${s}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="choice"><input type="checkbox" checked={prefs.contrast} onChange={(e) => prefs.set({ contrast: e.target.checked })} /><strong>{t('settings.contrast')}</strong></label>
        <label className="choice"><input type="checkbox" checked={prefs.reduceMotion} onChange={(e) => prefs.set({ reduceMotion: e.target.checked })} /><strong>{t('settings.motion')}</strong></label>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.2rem' }}>{t('settings.codeWord')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('settings.codeWordHelp')}</p>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); if (word.trim()) { await setCodeWord(word); setWord(''); setWordSaved(true); } }}>
          <label htmlFor="cw" className="sr-only">{t('settings.codeWord')}</label>
          <input id="cw" type="text" autoComplete="off" value={word} onChange={(e) => { setWord(e.target.value); setWordSaved(false); }} style={{ maxWidth: 260 }} />
          <button className="btn btn-primary" disabled={!word.trim()}>{t('common.save')}</button>
        </form>
        {wordSaved && <p className="callout callout-ok small" role="status" style={{ margin: 0 }}>{t('settings.codeWordSaved')}</p>}
        <div><button className="btn btn-ghost" onClick={lock}>{t('settings.lock')}</button></div>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.2rem' }}>{t('settings.privacy')}</h2>
        <p style={{ margin: 0 }}>{t('settings.privacyBody')}</p>
        <div>
          <h3>{t('settings.key')}</h3>
          <p className="small muted">{t('settings.keyHelp')}</p>
          <p className="mono" style={{ fontSize: '1rem' }}>{fp}</p>
        </div>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.2rem' }}>{t('settings.demo')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('settings.demoHelp')}</p>
        <div>
          <button className="btn btn-ghost" onClick={addDemo} disabled={demo !== null}>
            {demo ? t('settings.demoLoading', { n: demo.n, total: demo.total }) : t('settings.loadDemo')}
          </button>
        </div>
      </section>

      <section className="card stack" style={{ borderColor: '#f3b8b2' }}>
        <h2 style={{ fontSize: '1.2rem', color: 'var(--bad)' }}>{t('settings.danger')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('settings.dangerHelp')}</p>
        <div className="field" style={{ maxWidth: 280 }}>
          <label htmlFor="wipe">{t('settings.dangerConfirm')}</label>
          <input id="wipe" type="text" autoComplete="off" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
        </div>
        <div>
          <button className="btn btn-danger" disabled={confirmText.trim().toUpperCase() !== 'DELETE'} onClick={async () => { await wipeVault(); lock(); }}>
            {t('settings.dangerButton')}
          </button>
        </div>
      </section>
    </div>
  );
}
