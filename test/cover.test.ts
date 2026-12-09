import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { verifyBundle } from '../src/lib/bundle';

const roots = ['digicert-ca.pem', 'freetsa-ca.pem'].map((f) => readFileSync(`public/tsa/${f}`, 'utf8'));
const sample = () => JSON.parse(readFileSync('public/samples/intact.json', 'utf8'));

describe('verifier: timestamp cover (real DigiCert token)', () => {
  it('earlier items without their own timestamp pass, covered by the last one', async () => {
    const b = sample();
    for (const it of b.items.slice(0, 3)) delete it.timestamp;
    const r = await verifyBundle(b, roots);
    expect(r.ok).toBe(true);
    expect(r.items.map((i) => i.timestamp)).toEqual(['pass', 'pass', 'pass', 'pass']);
    expect(r.items.slice(0, 3).map((i) => i.coveredBy)).toEqual([3, 3, 3]);
    expect(r.items.flatMap((i) => i.problems)).toEqual([]);
  });

  it('cover stops at an edited item', async () => {
    const b = sample();
    for (const it of b.items.slice(0, 3)) delete it.timestamp;
    b.items[1].content.text = 'changed';
    const r = await verifyBundle(b, roots);
    expect(r.ok).toBe(false);
    expect(r.items[1]!.content).toBe('fail');
    expect(r.items[1]!.coveredBy).toBeUndefined();
    expect(r.items[0]!.timestamp).toBe('warn'); // cannot be vouched for past the broken item
    expect(r.items[2]!.coveredBy).toBe(3);
  });
});
