// Escalation radar: level, reasons, a severity timeline and what to do next.
import { useMemo, useState } from 'react';
import { useI18n, type TFunction } from '../i18n';
import type { Key } from '../i18n/en';
import { useVault } from '../state/vault';
import { computeRadar, type RadarLevel, type RadarPoint } from '../lib/radar';
import type { Tab } from './VaultApp';
import { WellbeingCard } from '../components/WellbeingCard';
import { AccountsCard } from '../components/AccountsCard';

const LEVELS: RadarLevel[] = ['calm', 'watch', 'rising', 'danger'];
const SEV_COLORS = ['#9aa3ad', '#2c8a8b', '#c58a12', '#d9622b', '#d1352a', '#8f1d15'];

function Dial({ level }: { level: RadarLevel }) {
  const i = LEVELS.indexOf(level);
  return (
    <svg className="radar-dial" viewBox="0 0 100 100" aria-hidden="true">
      {[44, 32, 20].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="2" />)}
      <circle cx="50" cy="50" r={10 + i * 11} fill="var(--lvl)" opacity="0.18" />
      <circle cx="50" cy="50" r={6 + i * 3} fill="var(--lvl)" />
      <line x1="50" y1="50" x2={50 + 44 * Math.cos(-Math.PI / 4)} y2={50 + 44 * Math.sin(-Math.PI / 4)} stroke="var(--lvl)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function SeverityChart({ points, t, formatDate }: { points: RadarPoint[]; t: TFunction; formatDate: (s: string, w?: boolean) => string }) {
  if (points.length === 0) return <p className="muted">{t('radar.chartEmpty')}</p>;
  const W = 640, H = 220, L = 34, R = 12, T = 14, B = 34;
  const times = points.map((p) => new Date(p.at).getTime());
  const min = Math.min(...times), max = Math.max(...times);
  const x = (tm: number) => (max === min ? (L + W - R) / 2 : L + ((tm - min) / (max - min)) * (W - L - R));
  const y = (s: number) => T + (1 - s / 5) * (H - T - B);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(times[i]!).toFixed(1)},${y(p.severity).toFixed(1)}`).join(' ');
  return (
    <figure className="chart" style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('radar.chart')}>
        {[0, 1, 2, 3, 4, 5].map((s) => (
          <g key={s}>
            <line x1={L} x2={W - R} y1={y(s)} y2={y(s)} stroke="var(--line)" strokeDasharray={s % 5 ? '3 4' : undefined} />
            <text x={L - 8} y={y(s) + 4} fontSize="11" textAnchor="end" fill="var(--ink-3)">{s}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--plum)" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(times[i]!)} cy={y(p.severity)} r="6" fill={SEV_COLORS[p.severity]} stroke="#fff" strokeWidth="2">
            <title>{`${formatDate(p.at)}: ${t(`severity.${p.severity}` as Key)}`}</title>
          </circle>
        ))}
        <text x={L} y={H - 10} fontSize="11" fill="var(--ink-3)">{formatDate(points[0]!.at, false)}</text>
        <text x={W - R} y={H - 10} fontSize="11" fill="var(--ink-3)" textAnchor="end">{formatDate(points[points.length - 1]!.at, false)}</text>
      </svg>
      <figcaption className="small muted">{t('radar.chart')}</figcaption>
      <table className="sr-only">
        <tbody>{points.map((p, i) => <tr key={i}><td>{formatDate(p.at)}</td><td>{p.severity}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

function HourChart({ hours, peak, t }: { hours: number[]; peak?: { from: number; to: number }; t: TFunction }) {
  const max = Math.max(1, ...hours);
  const inPeak = (h: number) => !!peak && ((h - peak.from + 24) % 24) < 4;
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="0 0 480 120" role="img" aria-label={t('radar.whenTitle')} style={{ width: '100%', height: 'auto' }}>
        {hours.map((n, h) => {
          const bh = (n / max) * 84;
          return (
            <g key={h}>
              <rect x={h * 20 + 2} y={96 - bh} width={16} height={Math.max(bh, n ? 2 : 0)} rx={3} fill={inPeak(h) ? 'var(--bad)' : 'var(--plum)'} opacity={inPeak(h) ? 0.9 : 0.55} />
              {h % 6 === 0 && <text x={h === 0 ? 2 : h * 20 + 10} y={112} fontSize="10" textAnchor={h === 0 ? "start" : "middle"} fill="var(--ink-3)">{String(h).padStart(2, '0')}:00</text>}
            </g>
          );
        })}
        <line x1="0" x2="480" y1="96.5" y2="96.5" stroke="var(--line)" />
      </svg>
      <table className="sr-only"><tbody>{hours.map((n, h) => <tr key={h}><td>{h}:00</td><td>{n}</td></tr>)}</tbody></table>
    </figure>
  );
}

export function Radar({ go }: { go: (t: Tab) => void }) {
  const { t, formatDate } = useI18n();
  const { items, aliases } = useVault();
  const radar = useMemo(() => computeRadar(items, undefined, aliases), [items, aliases]);
  const maxCat = Math.max(1, ...radar.categories.map((c) => c.count));
  const [allReasons, setAllReasons] = useState(false);
  const shownReasons = allReasons ? radar.reasons : radar.reasons.slice(0, 5);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>{t('radar.title')}</h1>
        <p>{t('radar.intro')}</p>
      </div>
      {!radar.enough ? (
        <>
          <div className="card"><p style={{ margin: 0 }}>{t('radar.notEnough')}</p></div>
          <WellbeingCard onHelp={() => go('help')} />
        </>
      ) : (
        <>
          <section className={`card radar-${radar.level} stack`} aria-live="polite">
            <div className="radar-level">
              <Dial level={radar.level} />
              <div>
                <div className="small muted">{t('radar.level')}</div>
                <p className="level-name">{t(`radar.level.${radar.level}`)}</p>
                <p style={{ margin: 0 }}>{t(`radar.desc.${radar.level}`)}</p>
              </div>
            </div>
            {radar.reasons.length > 0 && (
              <div>
                <h3>{t('radar.why')}</h3>
                <ul className="reasons">
                  {shownReasons.map((r) => <li key={r.key}>{t(r.key as Key, r.params)}</li>)}
                </ul>
                {radar.reasons.length > 5 && (
                  <button className="btn btn-ghost btn-small" style={{ marginTop: 6 }} aria-expanded={allReasons} onClick={() => setAllReasons(!allReasons)}>
                    {allReasons ? t('evidence.showLess') : t('radar.moreReasons', { n: radar.reasons.length - 5 })}
                  </button>
                )}
              </div>
            )}
            {(radar.level === 'rising' || radar.level === 'danger') && (
              <div>
                <h3>{t('radar.whatNow')}</h3>
                <div className="row">
                  <button className="btn btn-primary" onClick={() => go('help')}>{t('radar.action.safetyPlan')}</button>
                  <button className="btn btn-ghost" onClick={() => go('report')}>{t('radar.action.report')}</button>
                  <button className="btn btn-ghost" onClick={() => go('help')}>{t('radar.action.help')}</button>
                </div>
              </div>
            )}
          </section>
          <WellbeingCard onHelp={() => go('help')} />
          <section className="card">
            <SeverityChart points={radar.points} t={t} formatDate={formatDate} />
          </section>
          {radar.hours.some((n) => n > 0) && (
            <section className="card stack">
              <h3 style={{ margin: 0 }}>{t('radar.whenTitle')}</h3>
              <HourChart hours={radar.hours} peak={radar.peak} t={t} />
              <p className="small" style={{ margin: 0 }}>
                {radar.peak
                  ? t('radar.whenPeak', { from: String(radar.peak.from).padStart(2, '0'), to: String(radar.peak.to).padStart(2, '0'), pct: Math.round(radar.peak.share * 100) })
                  : t('radar.whenSpread')}
              </p>
              {radar.peak && <p className="small muted" style={{ margin: 0 }}>{t('radar.whenTip')}</p>}
            </section>
          )}
          <AccountsCard />
          {radar.categories.length > 0 && (
            <section className="card">
              <h3>{t('radar.categories')}</h3>
              <div className="bars">
                {radar.categories.map((c) => (
                  <div className="bar" key={c.category}>
                    <span>{t(`cat.${c.category}`)}</span>
                    <span className="bar-track"><span className="bar-fill" style={{ display: 'block', width: `${(c.count / maxCat) * 100}%` }} /></span>
                    <span className="small">{c.count}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
