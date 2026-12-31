// A warning that something will be erased, confirmed by typing DELETE.
import { useId } from 'react';
import { useI18n } from '../i18n';

export const isConfirmed = (text: string) => text.trim().toUpperCase() === 'DELETE';

export function ConfirmErase({ text, value, onChange }: { text: string; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="callout callout-danger stack">
      <p style={{ margin: 0 }}>{text}</p>
      <div className="field">
        <label htmlFor={id}>{t('settings.dangerConfirm')}</label>
        <input id={id} type="text" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}
