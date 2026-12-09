// Unlock an existing vault, or create one the first time.
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { BadBackupError, createVault, importBackup, setCodeWord, unlockVault, vaultExists, WrongPassphraseError, DEFAULT_CODE_WORD } from '../lib/vault';
import { useVault } from '../state/vault';

export function Unlock() {
  const { t } = useI18n();
  const { open, lock } = useVault();
  const [exists, setExists] = useState<boolean | null>(null);
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [word, setWord] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function restore(file: File) {
    setError('');
    try {
      const n = await importBackup(JSON.parse(await file.text()));
      setNotice(t('setup.restoreDone', { n }));
      setPass('');
      setExists(true);
    } catch (e) {
      setError(e instanceof BadBackupError || e instanceof SyntaxError ? t('setup.restoreBad') : String(e));
    }
  }

  useEffect(() => {
    vaultExists().then(setExists);
  }, []);

  async function submitUnlock(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await open(await unlockVault(pass));
    } catch (err) {
      setError(err instanceof WrongPassphraseError ? t('unlock.wrong') : String(err));
      setBusy(false);
    }
  }

  async function submitCreate(e: FormEvent) {
    e.preventDefault();
    if (pass.length < 8) return setError(t('setup.tooShort'));
    if (pass !== pass2) return setError(t('setup.mismatch'));
    setBusy(true);
    setError('');
    if (word.trim()) await setCodeWord(word);
    await open(await createVault(pass));
  }

  if (exists === null) return <div className="unlock"><span className="spinner" aria-label={t('common.loading')} /></div>;

  return (
    <main className="unlock">
      {exists ? (
        <form className="card stack" onSubmit={submitUnlock}>
          <h1 style={{ fontSize: '1.6rem' }}>{t('unlock.title')}</h1>
          {notice && <p className="callout callout-ok small" role="status" style={{ margin: 0 }}>{notice}</p>}
          <div className="field">
            <label htmlFor="pass">{t('unlock.passphrase')}</label>
            <input id="pass" type="password" autoFocus autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </div>
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || !pass}>{busy ? t('unlock.opening') : t('unlock.open')}</button>
          <button type="button" className="btn btn-ghost btn-block" onClick={lock}>{t('unlock.backToPlants')}</button>
        </form>
      ) : (
        <form className="card stack" onSubmit={submitCreate}>
          <h1 style={{ fontSize: '1.6rem' }}>{t('setup.title')}</h1>
          <p className="muted">{t('setup.intro')}</p>
          <div className="field">
            <label htmlFor="new-pass">{t('setup.passphrase')}</label>
            <input id="new-pass" type="password" autoFocus autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="new-pass2">{t('setup.repeat')}</label>
            <input id="new-pass2" type="password" autoComplete="new-password" value={pass2} onChange={(e) => setPass2(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="code-word">{t('setup.codeWord')}</label>
            <input id="code-word" type="text" autoComplete="off" placeholder={DEFAULT_CODE_WORD} value={word} onChange={(e) => setWord(e.target.value)} />
            <span className="help">{t('setup.codeWordHelp')}</span>
          </div>
          <p className="callout callout-warn small" style={{ margin: 0 }}>{t('setup.warning')}</p>
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? t('setup.creating') : t('setup.create')}</button>
          <details>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{t('setup.restore')}</summary>
            <p className="small muted">{t('setup.restoreHelp')}</p>
            <input id="restore" type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ''; }} />
            <label htmlFor="restore" className="btn btn-ghost btn-small" style={{ cursor: 'pointer' }}>📂 {t('setup.restore')}</label>
          </details>
          <button type="button" className="btn btn-ghost btn-block" onClick={lock}>{t('unlock.backToPlants')}</button>
        </form>
      )}
    </main>
  );
}
