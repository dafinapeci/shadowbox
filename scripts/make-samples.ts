// Writes public/samples/intact.json and tampered.json for the verifier's "try a sample" buttons.
// Run: npx tsx scripts/make-samples.ts   (needs network for real RFC 3161 timestamps)
import { writeFileSync, readFileSync } from 'node:fs';
import { generateSigningKey } from '../src/lib/crypto.js';
import { makeSeal } from '../src/lib/seal.js';
import { buildBundle, verifyBundle } from '../src/lib/bundle.js';
import { requestTimestamp } from '../server/tsa.js';
import type { EvidenceContent, EvidenceItem } from '../src/lib/types.js';

const DAY = 86_400_000;
const now = Date.now();
const messages: Array<Omit<EvidenceContent, 'occurredAt'> & { daysAgo: number }> = [
  { daysAgo: 9, kind: 'message', platform: 'instagram', sender: '@alex.r_92', text: 'Why are you ignoring me?? Answer me. ANSWER ME' },
  { daysAgo: 6, kind: 'message', platform: 'whatsapp', sender: 'Unknown number', text: "You blocked me? Cute. You can't hide from me." },
  { daysAgo: 3, kind: 'message', platform: 'whatsapp', sender: 'Unknown number', text: 'I still have the photos you sent me. Unblock me by Friday or your whole faculty sees them.' },
  { daysAgo: 1, kind: 'message', platform: 'whatsapp', sender: 'Unknown number', text: "I know you finish class at 6. I'll be waiting outside the faculty." },
];

const { privateJwk, publicJwk } = await generateSigningKey();
const items: EvidenceItem[] = [];
for (const m of messages) {
  const { daysAgo, ...rest } = m;
  const content: EvidenceContent = { ...rest, occurredAt: new Date(now - daysAgo * DAY).toISOString() };
  const seal = await makeSeal(content, items.at(-1)?.seal, privateJwk);
  const ts = await requestTimestamp(seal.sealHash);
  items.push({ id: String(items.length), content, seal: { ...seal, timestamp: ts } });
}

const intact = await buildBundle(items, publicJwk, true);
const tampered = structuredClone(intact);
// Someone softened the threat in item 3 after it was sealed.
tampered.items[2]!.content!.text = 'I still have the photos you sent me. Please talk to me.';

const roots = ['digicert-ca.pem', 'freetsa-ca.pem'].map((f) => readFileSync(`public/tsa/${f}`, 'utf8'));
const a = await verifyBundle(intact, roots);
const b = await verifyBundle(tampered, roots);
console.log('intact ok:', a.ok, '| tampered ok:', b.ok, '| tampered problems:', b.items.flatMap((i) => i.problems));
writeFileSync('public/samples/intact.json', JSON.stringify(intact, null, 2));
writeFileSync('public/samples/tampered.json', JSON.stringify(tampered, null, 2));
