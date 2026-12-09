// Which items are covered by a later item's trusted timestamp (see bundle.ts for why that works).
import type { EvidenceItem, TimestampToken } from './types';

export function timestampCover(items: EvidenceItem[]): Map<string, { index: number; ts: TimestampToken }> {
  const sorted = [...items].sort((a, b) => a.seal.record.index - b.seal.record.index);
  const out = new Map<string, { index: number; ts: TimestampToken }>();
  let cover: { index: number; ts: TimestampToken } | undefined;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const it = sorted[i]!;
    if (it.seal.timestamp) cover = { index: it.seal.record.index, ts: it.seal.timestamp };
    else if (cover) out.set(it.id, cover);
    // A gap in the chain (a deleted item) breaks the cover.
    const prev = sorted[i - 1];
    if (prev && it.seal.record.prev !== prev.seal.sealHash) cover = undefined;
  }
  return out;
}
