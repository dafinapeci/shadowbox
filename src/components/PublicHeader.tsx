import { Link } from 'react-router-dom';
import { useI18n, LOCALES, type Locale } from '../i18n';

export function PublicHeader() {
  const { t, locale, setLocale } = useI18n();
  return (
    <header className="public-header">
      <div className="wrap">
        <Link to="/welcome" className="brand"><span className="brand-mark" aria-hidden="true" />{t('app.name')}</Link>
        <div className="row" style={{ gap: 8 }}>
          <Link to="/verify" className="btn btn-ghost btn-small">{t('welcome.verify')}</Link>
          <label className="sr-only" htmlFor="pub-lang">{t('common.language')}</label>
          <select id="pub-lang" className="lang-select" value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {Object.entries(LOCALES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
    </header>
  );
}
