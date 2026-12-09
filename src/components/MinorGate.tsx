// Asked before any screenshot is saved or sent: material showing a minor is never stored.
import { useI18n } from '../i18n';

export function MinorGate({ answer, onAnswer }: { answer: 'yes' | 'no' | null; onAnswer: (a: 'yes' | 'no') => void }) {
  const { t } = useI18n();
  if (answer === 'yes') {
    return (
      <div className="callout callout-danger stack" role="alert">
        <strong>{t('minor.title')}</strong>
        <p style={{ margin: 0 }}>{t('minor.body')}</p>
        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
          <li><a href="https://takeitdown.ncmec.org" target="_blank" rel="noreferrer noopener">{t('minor.takeItDown')}</a></li>
          <li>{t('minor.police')}</li>
          <li>{t('minor.trusted')}</li>
        </ul>
      </div>
    );
  }
  return (
    <div className="callout callout-plum" role="group" aria-labelledby="minor-q">
      <p id="minor-q" style={{ fontWeight: 600 }}>{t('minor.question')}</p>
      <div className="row">
        <button type="button" className="btn btn-ghost btn-small" onClick={() => onAnswer('yes')}>{t('minor.yes')}</button>
        <button type="button" className="btn btn-primary btn-small" onClick={() => onAnswer('no')}>{t('minor.no')}</button>
      </div>
    </div>
  );
}
