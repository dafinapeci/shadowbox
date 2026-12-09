// One tap to tell her trusted person she needs help, by text or WhatsApp, with her location if she wants.
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { useVault } from '../state/vault';
import { currentLocation, getContact, smsLink, sosMessage, whatsappLink, dialable, type TrustedContact } from '../lib/contact';

export function SosCard({ onSetUp }: { onSetUp?: () => void }) {
  const { t } = useI18n();
  const { session } = useVault();
  const [contact, setContactState] = useState<TrustedContact | undefined>();
  const [withLocation, setWithLocation] = useState(true);
  const [busy, setBusy] = useState(false);
  const [noLocation, setNoLocation] = useState(false);

  useEffect(() => {
    if (session) getContact(session).then(setContactState);
  }, [session]);

  if (!contact) {
    return (
      <section className="card card-tight stack sos-card">
        <strong>🤝 {t('sos.title')}</strong>
        <p className="small muted" style={{ margin: 0 }}>{t('sos.notSet')}</p>
        {onSetUp && <div><button className="btn btn-ghost btn-small" onClick={onSetUp}>{t('sos.setUp')}</button></div>}
      </section>
    );
  }

  async function send(via: 'sms' | 'whatsapp') {
    setBusy(true);
    setNoLocation(false);
    const loc = withLocation ? await currentLocation() : undefined;
    if (withLocation && !loc) setNoLocation(true);
    const body = sosMessage(t(loc ? 'sos.messageWithLocation' : 'sos.message'), loc);
    setBusy(false);
    const href = via === 'sms' ? smsLink(contact!.phone, body) : whatsappLink(contact!.phone, body);
    window.open(href, via === 'sms' ? '_self' : '_blank', 'noopener');
  }

  return (
    <section className="card card-tight stack sos-card" aria-labelledby="sos-h">
      <strong id="sos-h">🤝 {t('sos.titleWith', { name: contact.name })}</strong>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn-danger" disabled={busy} onClick={() => send('sms')}>{busy ? t('sos.locating') : `✉ ${t('sos.send')}`}</button>
        <button className="btn btn-ghost btn-small" disabled={busy} onClick={() => send('whatsapp')}>WhatsApp</button>
        <a className="btn btn-ghost btn-small" href={`tel:${dialable(contact.phone)}`}>📞 {t('help.call', { number: contact.name })}</a>
      </div>
      <label className="row small" style={{ gap: 6 }}>
        <input type="checkbox" checked={withLocation} onChange={(e) => setWithLocation(e.target.checked)} style={{ width: 18, height: 18, accentColor: 'var(--plum)' }} />
        {t('sos.includeLocation')}
      </label>
      {noLocation && <p className="small callout callout-warn" style={{ margin: 0 }}>{t('sos.noLocation')}</p>}
    </section>
  );
}
