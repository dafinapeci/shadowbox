// A short, factual statement she can paste into a report form, an email to a school, or a police form.
import type { TFunction } from '../i18n';
import type { Key } from '../i18n/en';
import type { EvidenceItem } from './types';

export function buildStatement(item: EvidenceItem, t: TFunction, formatDate: (iso: string) => string): string {
  const c = item.content;
  const a = item.analysis;
  const lines = [t('helper.s.intro'), ''];
  lines.push(t('helper.s.where', { platform: t(`platform.${c.platform}` as Key) }));
  if (c.sender) lines.push(t('helper.s.from', { sender: c.sender }));
  lines.push(t('helper.s.when', { date: formatDate(c.occurredAt) }));
  if (c.text) lines.push(t('helper.s.message', { text: c.text }));
  if (c.url) lines.push(t('helper.s.link', { url: c.url }));
  if (a?.isAbusive && a.categories.length) lines.push(t('helper.s.type', { types: a.categories.map((x) => t(`cat.${x}`)).join(', ') }));
  lines.push('', t('helper.s.evidence', { hash: item.seal.sealHash.slice(0, 16) }));
  if (c.platform !== 'in_person') lines.push(t('helper.s.ask'));
  return lines.join('\n');
}
