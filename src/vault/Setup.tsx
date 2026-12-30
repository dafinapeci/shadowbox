// Sets up her space, or restores one from a backup. Both erase what was here before, and
// the app cannot check whether there was anything, so both need a typed confirmation.
import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { BadBackupError, createVault, DEFAULT_CODE_WORD, importBackup, SamePassphraseError } from '../lib/vault';
import { useVault } from '../state/vault';
import { ConfirmErase, isConfirmed } from '../components/ConfirmErase';

export function Setup({ onBack }: { onBack: (notice?: string) => void }) {
  const { t } = useI18n();
  const { open, lock } = useVault();
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [safety, setSafety] = useState('');
  const [safety2, setSafety2] = useState('');
  const [word, setWord] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function restore(file: File) {
    setError('');
    setBusy(true);
    try {
      await importBackup(new Uint8Array(await file.arrayBuffer()));
      onBack(t('setup.restoreDone'));
    } catch (e) {
      setError(e instanceof BadBackupError ? t('setup.restoreBad') : String(e));
      setBusy(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pass.length < 8 || (safety && safety.length < 8)) return setError(t('setup.tooShort'));
    if (pass !== pass2 || safety !== safety2) return setError(t('setup.mismatch'));
    if (!isConfirmed(confirmText)) return;
    setBusy(true);
    setError('');
    try {
      await open(await createVault(pass, { safety: safety || undefined, codeWord: word }));
    } catch (err) {
      setError(err instanceof SamePassphraseError ? t('setup.safetySame') : String(err));
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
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
      <p className="callout callout-warn small" style={{ margin: 0 }}>{t('setup.warning')}</p>
      <div className="field">
        <label htmlFor="safety-pass">{t('setup.safety')}</label>
        <input id="safety-pass" type="password" autoComplete="off" value={safety} onChange={(e) => setSafety(e.target.value)} />
        <span className="help">{t('setup.safetyHelp')}</span>
      </div>
      {safety && (
        <div className="field">
          <label htmlFor="safety-pass2">{t('setup.repeat')}</label>
          <input id="safety-pass2" type="password" autoComplete="off" value={safety2} onChange={(e) => setSafety2(e.target.value)} />
        </div>
      )}
      <div className="field">
        <label htmlFor="code-word">{t('setup.codeWord')}</label>
        <input id="code-word" type="text" autoComplete="off" placeholder={DEFAULT_CODE_WORD} value={word} onChange={(e) => setWord(e.target.value)} />
        <span className="help">{t('setup.codeWordHelp')}</span>
      </div>
      <ConfirmErase text={t('setup.erases')} value={confirmText} onChange={setConfirmText} />
      {error && <p className="error-text" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy || !pass || !isConfirmed(confirmText)}>{busy ? t('setup.creating') : t('setup.create')}</button>
      <details>
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{t('setup.restore')}</summary>
        <p className="small muted">{t('setup.restoreHelp')}</p>
        <input id="restore" type="file" disabled={busy || !isConfirmed(confirmText)} onChange={(e) => { const f = e.target.files?.[0]; if (f) restore(f); e.target.value = ''; }} />
      </details>
      <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => onBack()}>{t('setup.haveSpace')}</button>
      <button type="button" className="btn btn-ghost btn-block" onClick={lock}>{t('unlock.backToPlants')}</button>
    </form>
  );
}
