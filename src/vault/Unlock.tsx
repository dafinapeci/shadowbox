// Asks for the passphrase. This screen is always the same, because the app itself does not
// know whether anything was set up here.
import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { unlockVault, WrongPassphraseError } from '../lib/vault';
import { useVault } from '../state/vault';
import { PassphraseField } from '../components/PassphraseField';
import { Setup } from './Setup';

export function Unlock({ setup = false }: { setup?: boolean }) {
  const { t } = useI18n();
  const { open, lock } = useVault();
  const [settingUp, setSettingUp] = useState(setup);
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function submit(e: FormEvent) {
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

  function backFromSetup(message = '') {
    setNotice(message);
    setError('');
    setPass('');
    setSettingUp(false);
  }

  return (
    <main className="unlock">
      {settingUp ? <Setup onBack={backFromSetup} /> : (
        <form className="card stack" onSubmit={submit}>
          <h1 style={{ fontSize: '1.6rem' }}>{t('unlock.title')}</h1>
          {notice && <p className="callout callout-ok small" role="status" style={{ margin: 0 }}>{notice}</p>}
          <PassphraseField id="pass" label={t('unlock.passphrase')} autoFocus value={pass} onChange={setPass} />
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="btn btn-primary btn-block" disabled={busy || !pass}>{busy ? t('unlock.opening') : t('unlock.open')}</button>
          <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => setSettingUp(true)}>{t('unlock.firstTime')}</button>
          <button type="button" className="btn btn-ghost btn-block" onClick={lock}>{t('unlock.backToPlants')}</button>
        </form>
      )}
    </main>
  );
}
