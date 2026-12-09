// Next to an explanation: where to report it, and a statement ready to paste.
import { useState } from 'react';
import { useI18n } from '../i18n';
import type { Key } from '../i18n/en';
import { PLATFORM_HELP } from '../data/platforms';
import { buildStatement } from '../lib/statement';
import type { EvidenceItem } from '../lib/types';

export function ReportHelper({ item }: { item: EvidenceItem }) {
  const { t, formatDate } = useI18n();
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState(false);
  const statement = buildStatement(item, t, formatDate);
  const help = PLATFORM_HELP[item.content.platform];

  async function copy() {
    try {
      await navigator.clipboard.writeText(statement);
      setCopied(true);
    } catch {
      setShown(true); // clipboard blocked: show the text to copy by hand
    }
  }

  return (
    <section className="card card-tight stack" aria-labelledby={`helper-${item.id}`}>
      <h3 id={`helper-${item.id}`} style={{ margin: 0 }}>{t('helper.title')}</h3>
      <div className="row" style={{ gap: 8 }}>
        {help && (
          <a className="btn btn-ghost btn-small" href={help} target="_blank" rel="noreferrer noopener">
            ↗ {t('helper.platformLink', { platform: t(`platform.${item.content.platform}` as Key) })}
          </a>
        )}
        <button type="button" className="btn btn-primary btn-small" onClick={copy}>⧉ {t('helper.copy')}</button>
        <button type="button" className="btn btn-ghost btn-small" aria-expanded={shown} onClick={() => setShown(!shown)}>{t('helper.preview')}</button>
      </div>
      {copied && <p className="callout callout-ok small" role="status" style={{ margin: 0 }}>{t('helper.copied')}</p>}
      {shown && <pre className="item-text" style={{ fontFamily: 'inherit', margin: 0 }}>{statement}</pre>}
    </section>
  );
}
