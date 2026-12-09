// Escalation radar: reads the saved incidents and says whether things are getting worse.
// Deterministic and explainable: every level comes with the reasons that produced it.
import type { Category, EvidenceItem, RiskFlag } from './types';
import { people, type Aliases } from './aliases';

export type RadarLevel = 'calm' | 'watch' | 'rising' | 'danger';

const ORDER: RadarLevel[] = ['calm', 'watch', 'rising', 'danger'];
export const levelRank = (l: RadarLevel): number => ORDER.indexOf(l);

export interface RadarReason {
  key: string;
  params?: Record<string, number>;
  weight: number;
}

export interface RadarPoint {
  at: string;
  severity: number;
  index: number;
}

export interface RadarResult {
  enough: boolean;
  level: RadarLevel;
  score: number;
  reasons: RadarReason[];
  points: RadarPoint[];
  categories: { category: Category; count: number }[];
  /** Incidents per hour of the day (local time), 0–23. */
  hours: number[];
  /** The 4-hour window holding at least half of the incidents, if there is one. */
  peak?: { from: number; to: number; share: number };
}

/** Counts incidents by hour and finds a 4-hour window (wrapping past midnight) that holds most of them. */
export function timeOfDay(items: EvidenceItem[]): { hours: number[]; peak?: { from: number; to: number; share: number } } {
  const hours = Array<number>(24).fill(0);
  for (const i of items) {
    const d = new Date(i.content.occurredAt);
    if (!Number.isNaN(d.getTime())) hours[d.getHours()]!++;
  }
  const total = hours.reduce((a, b) => a + b, 0);
  if (total < 4) return { hours };
  let best = { from: 0, count: -1 };
  for (let from = 0; from < 24; from++) {
    const count = [0, 1, 2, 3].reduce((a, k) => a + hours[(from + k) % 24]!, 0);
    if (count > best.count) best = { from, count };
  }
  const share = best.count / total;
  return share >= 0.5 ? { hours, peak: { from: best.from, to: (best.from + 4) % 24, share } } : { hours };
}

const DAY = 86_400_000;
const DANGER_FLAGS: RiskFlag[] = ['threat_to_life', 'mentions_weapon'];
const SERIOUS_FLAGS: RiskFlag[] = [
  'mentions_location', 'threat_to_share_images', 'demands_or_ultimatum',
  'targets_family_or_friends', 'new_account_or_ban_evasion', 'knows_personal_info',
];

/** Least-squares slope of severity against time, in severity points per week. */
function slopePerWeek(points: RadarPoint[]): number {
  if (points.length < 3) return 0;
  const xs = points.map((p) => new Date(p.at).getTime() / (7 * DAY));
  const ys = points.map((p) => p.severity);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i]! - my);
    den += (x - mx) ** 2;
  });
  return den === 0 ? 0 : num / den;
}

export function computeRadar(items: EvidenceItem[], now = new Date(), aliases: Aliases = {}): RadarResult {
  const dated = items
    .filter((i) => i.analysis && !Number.isNaN(new Date(i.content.occurredAt).getTime()))
    .sort((a, b) => a.content.occurredAt.localeCompare(b.content.occurredAt));
  const points: RadarPoint[] = dated.map((i) => ({
    at: i.content.occurredAt,
    severity: i.analysis!.severity,
    index: i.seal.record.index,
  }));

  const catCount = new Map<Category, number>();
  for (const i of dated) for (const c of i.analysis!.categories) catCount.set(c, (catCount.get(c) ?? 0) + 1);
  const categories = [...catCount.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);

  const tod = timeOfDay(dated);
  if (dated.length < 2) return { enough: false, level: 'calm', score: 0, reasons: [], points, categories, ...tod };

  const reasons: RadarReason[] = [];
  const t = now.getTime();
  const lastWeek = dated.filter((i) => t - new Date(i.content.occurredAt).getTime() <= 7 * DAY).length;
  const weekBefore = dated.filter((i) => {
    const age = t - new Date(i.content.occurredAt).getTime();
    return age > 7 * DAY && age <= 14 * DAY;
  }).length;
  if (lastWeek >= 3 || (lastWeek >= 2 && lastWeek > weekBefore)) {
    reasons.push({ key: 'radar.reason.frequency', params: { now: lastWeek, before: weekBefore }, weight: lastWeek > weekBefore ? 15 : 8 });
  }

  const slope = slopePerWeek(points);
  if (slope >= 0.5) reasons.push({ key: 'radar.reason.severityRising', weight: 20 });

  const recent = dated.slice(-5);
  if (recent.some((i) => i.analysis!.severity >= 4)) reasons.push({ key: 'radar.reason.highSeverity', weight: 15 });

  const flagsSeen = new Set<RiskFlag>();
  for (const i of dated) for (const f of i.analysis!.riskFlags) flagsSeen.add(f);
  for (const f of DANGER_FLAGS) if (flagsSeen.has(f)) reasons.push({ key: `radar.reason.${f}`, weight: 40 });
  for (const f of SERIOUS_FLAGS) if (flagsSeen.has(f)) reasons.push({ key: `radar.reason.${f}`, weight: 12 });

  const who = people(dated.map((i) => i.content.sender), aliases);
  const accountCount = who.reduce((n, p) => n + p.accounts.length, 0);
  // One person behind several accounts is a strong sign they are evading blocks and won't stop.
  const multi = who.find((p) => p.accounts.length >= 2);
  if (multi) reasons.push({ key: 'radar.reason.samePerson', params: { n: multi.accounts.length }, weight: 14 });
  else if (accountCount >= 2) reasons.push({ key: 'radar.reason.accounts', params: { n: accountCount }, weight: 6 });

  const spanDays = Math.round(
    (new Date(dated[dated.length - 1]!.content.occurredAt).getTime() - new Date(dated[0]!.content.occurredAt).getTime()) / DAY,
  );
  if (spanDays >= 7) reasons.push({ key: 'radar.reason.span', params: { n: spanDays }, weight: 4 });

  const score = Math.min(100, reasons.reduce((s, r) => s + r.weight, 0));
  const hasDangerFlag = DANGER_FLAGS.some((f) => flagsSeen.has(f));
  const locationPlusThreat = flagsSeen.has('mentions_location') && dated.some((i) => i.analysis!.categories.includes('threat'));
  let level: RadarLevel = score >= 60 ? 'danger' : score >= 35 ? 'rising' : score >= 12 ? 'watch' : 'calm';
  if (hasDangerFlag || locationPlusThreat) level = 'danger';

  if (tod.peak) reasons.push({ key: 'radar.reason.timeOfDay', params: { from: tod.peak.from, to: tod.peak.to, pct: Math.round(tod.peak.share * 100) }, weight: 2 });
  reasons.sort((a, b) => b.weight - a.weight);
  return { enough: true, level, score: hasDangerFlag ? Math.max(score, 80) : score, reasons, points, categories, ...tod };
}
