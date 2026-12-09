// Sealing: fingerprint the content, sign a record that links to the previous one,
// then ask a timestamp authority to vouch for when the record existed.
import { canonicalJson } from './canonical';
import { hashCanonical, sha256Hex, signBytes } from './crypto';
import { utf8 } from './encoding';
import { GENESIS, type EvidenceContent, type Seal, type SealRecord, type TimestampToken } from './types';

export async function contentHash(content: EvidenceContent): Promise<string> {
  return hashCanonical(content);
}

export function recordBytes(record: SealRecord): Uint8Array<ArrayBuffer> {
  return utf8(canonicalJson(record));
}

export async function makeSeal(
  content: EvidenceContent,
  previous: Seal | undefined,
  privateJwk: JsonWebKey,
  savedAt = new Date().toISOString(),
): Promise<Seal> {
  const record: SealRecord = {
    v: 1,
    index: previous ? previous.record.index + 1 : 0,
    savedAt,
    contentHash: await contentHash(content),
    prev: previous ? previous.sealHash : GENESIS,
  };
  const bytes = recordBytes(record);
  return { record, sealHash: await sha256Hex(bytes), signature: await signBytes(privateJwk, bytes) };
}

/** Asks our API to get an RFC 3161 timestamp for the seal. Returns undefined when offline. */
export async function fetchTimestamp(sealHash: string, signal?: AbortSignal): Promise<TimestampToken | undefined> {
  try {
    const res = await fetch('/api/timestamp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hash: sealHash }),
      signal,
    });
    if (!res.ok) return undefined;
    const body = (await res.json()) as TimestampToken;
    return body.token ? body : undefined;
  } catch {
    return undefined;
  }
}

/** A short, readable name for a timestamp authority host. */
export function tsaLabel(host: string): string {
  if (/digicert/i.test(host)) return 'DigiCert';
  if (/freetsa/i.test(host)) return 'FreeTSA';
  return host;
}
