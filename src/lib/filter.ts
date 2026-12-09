// Search and filters for the evidence list.
import type { EvidenceItem, Platform } from './types';

export interface EvidenceFilter {
  query: string;
  platform: Platform | 'all';
  seriousOnly: boolean;
  newestFirst: boolean;
}

export const NO_FILTER: EvidenceFilter = { query: '', platform: 'all', seriousOnly: false, newestFirst: false };

const fold = (s: string) => s.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

export function filterEvidence(items: EvidenceItem[], f: EvidenceFilter): EvidenceItem[] {
  const q = fold(f.query.trim());
  const out = items.filter((i) => {
    if (f.platform !== 'all' && i.content.platform !== f.platform) return false;
    if (f.seriousOnly && (i.analysis?.severity ?? 0) < 4) return false;
    if (!q) return true;
    const hay = [i.content.text, i.content.sender, i.content.url, i.note, i.analysis?.summary, ...(i.analysis?.categories ?? [])]
      .filter(Boolean)
      .join(' ');
    return fold(hay).includes(q);
  });
  out.sort((a, b) => a.content.occurredAt.localeCompare(b.content.occurredAt));
  return f.newestFirst ? out.reverse() : out;
}

export function isFiltered(f: EvidenceFilter): boolean {
  return f.query.trim() !== '' || f.platform !== 'all' || f.seriousOnly;
}
