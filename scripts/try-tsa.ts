// Manual check: stamps a test record at each TSA and verifies the token.
import { readFileSync } from 'node:fs';
import { requestTimestamp } from '../server/tsa.js';
import { checkTimestamp } from '../src/lib/tsp.js';
import { sha256Hex } from '../src/lib/crypto.js';
import { utf8 } from '../src/lib/encoding.js';

const data = utf8('{"test":"shadowbox"}');
const digest = await sha256Hex(data);
const roots = ['freetsa-ca.pem', 'digicert-ca.pem'].map((f) => readFileSync(`public/tsa/${f}`, 'utf8'));
for (const url of ['http://timestamp.digicert.com', 'https://freetsa.org/tsr']) {
  try {
    const r = await requestTimestamp(digest, [url]);
    const c = await checkTimestamp(r.token, data, roots);
    console.log(url, r.genTime, 'imprint', c.imprintMatches, 'sig', c.signatureValid, c.error ?? '', c.info.tsaName);
    const tampered = await checkTimestamp(r.token, utf8('{"test":"shadowbox!"}'), roots);
    console.log('  tampered data -> imprint', tampered.imprintMatches, 'sig', tampered.signatureValid);
    const noRoots = await checkTimestamp(r.token, data, [roots[0]!]);
    console.log('  wrong root only -> sig', noRoots.signatureValid, noRoots.error ?? '');
  } catch (e) {
    console.log(url, 'FAILED', (e as Error).message);
  }
}
