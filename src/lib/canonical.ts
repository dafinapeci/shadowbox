// Deterministic JSON: object keys sorted, no whitespace, undefined dropped.
// The same object always gives the same bytes, so its hash and signature are stable.

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

function normalise(value: unknown): Json | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('canonical JSON cannot hold NaN or Infinity');
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => normalise(v) ?? null);
  if (typeof value === 'object') {
    const out: { [k: string]: Json } = {};
    for (const key of Object.keys(value as object).sort()) {
      const v = normalise((value as Record<string, unknown>)[key]);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  throw new Error(`canonical JSON cannot hold ${typeof value}`);
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalise(value) ?? null);
}
