// Asks an RFC 3161 timestamp authority to stamp a SHA-256 digest.
// Runs in the API function because TSAs do not allow browser (CORS) requests.
import { buildTimestampRequest, parseTimestamp } from '../src/lib/tsp.js';
import { fromHex, toB64 } from '../src/lib/encoding.js';

// DigiCert first: it is the more reliable of the two. FreeTSA is the fallback.
export const TSA_URLS = ['http://timestamp.digicert.com', 'https://freetsa.org/tsr'];

export interface TimestampResult {
  tsa: string;
  token: string;
  genTime: string;
}

export async function requestTimestamp(digestHex: string, urls = TSA_URLS): Promise<TimestampResult> {
  if (!/^[0-9a-f]{64}$/i.test(digestHex)) throw new Error('expected a SHA-256 hex digest');
  const body = buildTimestampRequest(fromHex(digestHex));
  const failures: string[] = [];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/timestamp-query' },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const der = new Uint8Array(await res.arrayBuffer());
      const info = parseTimestamp(der);
      if (info.imprintHex !== digestHex.toLowerCase()) throw new Error('TSA stamped a different digest');
      return { tsa: new URL(url).hostname, token: toB64(der), genTime: info.genTime };
    } catch (e) {
      failures.push(`${new URL(url).hostname}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  throw new Error(`every timestamp authority failed (${failures.join('; ')})`);
}
