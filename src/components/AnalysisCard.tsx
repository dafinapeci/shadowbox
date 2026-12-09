import { useI18n } from '../i18n';
import type { Analysis } from '../lib/types';
import { usePrefs } from '../state/prefs';
import { ReadAloud } from './ReadAloud';

export function SeverityChip({ severity }: { severity: number }) {
  const { t } = useI18n();
  return <span className={`chip sev-${severity}`}>{t(`severity.${severity}` as 'severity.0')}</span>;
}

export function AnalysisCard({ analysis, onHelp }: { analysis: Analysis; onHelp?: () => void }) {
  const { t } = useI18n();
  const { countryInfo } = usePrefs();
  const sev = analysis.severity;
  return (
    <section className={`card result sevb-${sev} stack`} aria-live="polite">
      {analysis.urgent && (
        <div className="callout callout-danger" role="alert">
          <strong>{t('result.urgentTitle')}</strong>
          <p style={{ margin: '4px 0 8px' }}>{t('result.urgentBody', { number: countryInfo.emergency })}</p>
          <div className="row">
            <a className="btn btn-danger btn-small" href={`tel:${countryInfo.emergency}`}>{t('help.call', { number: countryInfo.emergency })}</a>
            {onHelp && <button className="btn btn-ghost btn-small" onClick={onHelp}>{t('result.seeHelp')}</button>}
          </div>
        </div>
      )}
      <div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <SeverityChip severity={sev} />
          <span className="small muted">{t(`result.source.${analysis.source}`, { model: analysis.model ?? '' })}</span>
        </div>
        <div className="meter" role="img" aria-label={t('severity.label', { n: sev, label: t(`severity.${sev}` as 'severity.0') })}>
          {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= sev ? `on sev-${sev}` : ''} />)}
        </div>
        {(analysis.categories.length > 0 || analysis.riskFlags.length > 0) && (
          <div className="row" style={{ gap: 6 }}>
            {analysis.categories.map((c) => <span key={c} className={`chip sev-${Math.max(2, sev)}`}>{t(`cat.${c}`)}</span>)}
            {analysis.riskFlags.map((f) => <span key={f} className="chip chip-outline">⚑ {t(`flag.${f}`)}</span>)}
          </div>
        )}
      </div>
      {analysis.isAbusive && <p className="not-your-fault">{t('result.notYourFault')}</p>}
      <div>
        <h3>{t('result.whatsHappening')}</h3>
        <p>{analysis.summary}</p>
      </div>
      {analysis.whyItMatters && (
        <div>
          <h3>{t('result.whyItMatters')}</h3>
          <p>{analysis.whyItMatters}</p>
        </div>
      )}
      {analysis.nextSteps.length > 0 && (
        <div>
          <h3>{t('result.nextSteps')}</h3>
          <ol>{analysis.nextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </div>
      )}
      {analysis.isAbusive && (
        <div className="grid-2">
          <div>
            <h3>{t('result.reportAs')}</h3>
            <p className="chip chip-outline" style={{ fontSize: '0.9rem' }}>{analysis.platformReportReason}</p>
          </div>
          {analysis.legalNote && (
            <div>
              <h3>{t('result.law')}</h3>
              <p className="small">{analysis.legalNote}</p>
            </div>
          )}
        </div>
      )}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="small muted" style={{ margin: 0 }}>{t('result.disclaimer')}</p>
        <ReadAloud text={[analysis.isAbusive ? t('result.notYourFault') : '', analysis.summary, analysis.whyItMatters, ...analysis.nextSteps].filter(Boolean).join(' ')} />
      </div>
    </section>
  );
}
