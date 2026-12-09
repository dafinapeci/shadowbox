// Display, language, code word, demo case, signing key and erase.
import { useEffect, useState } from 'react';
import { useI18n, LOCALES, type Locale } from '../i18n';
import { usePrefs, type TextSize, type Theme } from '../state/prefs';
import { useVault } from '../state/vault';
import {
  exportBackup, hasSafetyPassphrase, removeSafetyPassphrase, SamePassphraseError, setCodeWord, setSafetyPassphrase, wipeVault,
} from '../lib/vault';
import { download } from '../lib/download';
import { clearContact, getContact, setContact } from '../lib/contact';
import { keyFingerprint } from '../lib/crypto';
import { loadDemoCase } from '../lib/demo';
import { requestMotionPermission } from '../lib/shake';

export function Settings() {
  const { t, locale, setLocale } = useI18n();
  const prefs = usePrefs();
  const { session, lock, refresh, items } = useVault();
  const [word, setWord] = useState('');
  const [wordSaved, setWordSaved] = useState(false);
  const [shakeDenied, setShakeDenied] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [fp, setFp] = useState('');
  const [demo, setDemo] = useState<{ n: number; total: number } | null>(null);
  const [safetyOn, setSafetyOn] = useState(false);
  const [safetyPass, setSafetyPass] = useState('');
  const [safetyMsg, setSafetyMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [safetyBusy, setSafetyBusy] = useState(false);
  const decoy = session?.decoy ?? false;
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactSaved, setContactSaved] = useState(false);
  const [hasContact, setHasContact] = useState(false);

  useEffect(() => {
    if (!session) return;
    getContact(session).then((c) => {
      if (c) {
        setContactName(c.name);
        setContactPhone(c.phone);
        setHasContact(true);
      }
    });
  }, [session]);

  useEffect(() => {
    hasSafetyPassphrase().then(setSafetyOn);
  }, []);

  async function saveSafety() {
    setSafetyBusy(true);
    setSafetyMsg(null);
    try {
      await setSafetyPassphrase(safetyPass);
      setSafetyPass('');
      setSafetyOn(true);
      setSafetyMsg({ ok: true, text: t('settings.safetySaved') });
    } catch (e) {
      setSafetyMsg({ ok: false, text: e instanceof SamePassphraseError ? t('settings.safetySame') : String(e) });
    } finally {
      setSafetyBusy(false);
    }
  }

  async function backup() {
    const b = await exportBackup();
    download(JSON.stringify(b), `sprout-garden-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
  }

  useEffect(() => {
    if (session) keyFingerprint(session.publicJwk).then(setFp);
  }, [session]);

  async function addDemo() {
    if (!session) return;
    setDemo({ n: 0, total: 1 });
    await loadDemoCase(session, items, locale, (n, total) => setDemo({ n, total }));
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
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>{t('settings.theme')}</legend>
          <div className="segmented">
            {(['system', 'light', 'dark'] as Theme[]).map((th) => (
              <label key={th}>
                <input type="radio" name="theme" checked={prefs.theme === th} onChange={() => prefs.set({ theme: th })} />
                <span>{t(`settings.theme.${th}`)}</span>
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
        <label className="choice">
          <input type="checkbox" checked={prefs.shakeToLeave} onChange={async (e) => {
            const on = e.target.checked;
            const allowed = on && (await requestMotionPermission());
            setShakeDenied(on && !allowed);
            prefs.set({ shakeToLeave: allowed });
          }} />
          <span><strong>{t('settings.shake')}</strong><span className="small muted">{t('settings.shakeHelp')}</span></span>
        </label>
        {shakeDenied && <p className="small callout callout-warn" role="status" style={{ margin: 0 }}>{t('settings.shakeDenied')}</p>}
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
        <h2 style={{ fontSize: '1.2rem' }}>{t('settings.contact')}</h2>
        <p className="muted" style={{ margin: 0 }}>{t('settings.contactHelp')}</p>
        <form className="grid-2" onSubmit={async (e) => { e.preventDefault(); if (!session || !contactName.trim() || contactPhone.replace(/D/g, '').length < 5) return; await setContact(session, { name: contactName, phone: contactPhone }); setHasContact(true); setContactSaved(true); }}>
          <div className="field">
            <label htmlFor="c-name">{t('settings.contactName')}</label>
            <input id="c-name" type="text" autoComplete="off" value={contactName} onChange={(e) => { setContactName(e.target.value); setContactSaved(false); }} />
          </div>
          <div className="field">
            <label htmlFor="c-phone">{t('settings.contactPhone')}</label>
            <input id="c-phone" type="text" inputMode="tel" autoComplete="off" value={contactPhone} onChange={(e) => { setContactPhone(e.target.value); setContactSaved(false); }} placeholder="+383 …" />
          </div>
          <div className="row">
            <button className="btn btn-primary" disabled={!contactName.trim() || contactPhone.replace(/D/g, '').length < 5}>{t('common.save')}</button>
            {hasContact && <button type="button" className="btn btn-ghost" onClick={async () => { if (session) await clearContact(session); setHasContact(false); setContactName(''); setContactPhone(''); setContactSaved(false); }}>{t('settings.contactRemove')}</button>}
          </div>
        </form>
        {contactSaved && <p className="callout callout-ok small" role="status" style={{ margin: 0 }}>{t('settings.contactSaved')}</p>}
      </section>

      {!decoy && (
        <section className="card stack">
          <h2 style={{ fontSize: '1.2rem' }}>{t('settings.safety')}</h2>
          <p className="muted" style={{ margin: 0 }}>{t('settings.safetyHelp')}</p>
          {safetyOn && (
            <div className="row">
              <span className="chip sev-1">✓ {t('settings.safetyOn')}</span>
              <button className="btn btn-ghost btn-small" onClick={async () => { await removeSafetyPassphrase(); setSafetyOn(false); setSafetyMsg(null); }}>{t('settings.safetyRemove')}</button>
            </div>
          )}
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (safetyPass.length >= 8) saveSafety(); }}>
            <label htmlFor="safety-pass" className="sr-only">{t('settings.safety')}</label>
            <input id="safety-pass" type="password" autoComplete="new-password" value={safetyPass} onChange={(e) => setSafetyPass(e.target.value)} placeholder={t('setup.tooShort')} style={{ maxWidth: 300 }} />
            <button className="btn btn-primary" disabled={safetyPass.length < 8 || safetyBusy}>{safetyBusy ? t('setup.creating') : t('settings.safetySet')}</button>
          </form>
          {safetyMsg && <p className={`callout small ${safetyMsg.ok ? 'callout-ok' : 'callout-danger'}`} role="status" style={{ margin: 0 }}>{safetyMsg.text}</p>}
        </section>
      )}

      {!decoy && (
        <section className="card stack">
          <h2 style={{ fontSize: '1.2rem' }}>{t('settings.backup')}</h2>
          <p className="muted" style={{ margin: 0 }}>{t('settings.backupHelp')}</p>
          <div><button className="btn btn-ghost" onClick={backup}>⬇ {t('settings.backupButton')}</button></div>
        </section>
      )}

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
          <button className="btn btn-danger" disabled={confirmText.trim().toUpperCase() !== 'DELETE'} onClick={async () => { await wipeVault(session ?? undefined); lock(); }}>
            {t('settings.dangerButton')}
          </button>
        </div>
      </section>
    </div>
  );
}
