// The promise these checks describe: someone with one passphrase and a full copy of the
// browser's storage cannot tell whether a second space exists. See docs/deniability.md.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EvidenceItem } from '../src/lib/types';

const IT = 1000; // fast key derivation for tests
const MAIN_PASS = 'main passphrase';
const SAFETY_PASS = 'safety passphrase';
const ITEM_TEXT = 'I will find you';

const item = (id: string, index = 0, extra: Partial<EvidenceItem> = {}): EvidenceItem => ({
  id,
  content: { kind: 'message', platform: 'instagram', occurredAt: '2026-12-01T10:00:00.000Z', text: `${ITEM_TEXT} ${id}` },
  seal: { record: { v: 1, index, savedAt: '', contentHash: '', prev: '' }, sealHash: '', signature: '' },
  ...extra,
});

// ---- One browser profile: its own database and its own copy of the modules -----------

async function newProfile() {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  const v = await import('../src/lib/vault');
  const contact = await import('../src/lib/contact');
  const prefs = await import('../src/lib/securePrefs');
  await v.prepareStorage(); // what the first launch of Sprout does to storage
  return { v, contact, prefs };
}
type Profile = Awaited<ReturnType<typeof newProfile>>;
type Session = Awaited<ReturnType<Profile['v']['unlockVault']>>;

/** The only place that knows how spaces are set up, so a new design changes just this. */
async function setUp({ v }: Profile, withSafety: boolean): Promise<void> {
  await v.createVault(MAIN_PASS, { safety: withSafety ? SAFETY_PASS : undefined, iterations: IT });
}

/** Items plus every small setting a space can hold. */
async function fill({ v, contact, prefs }: Profile, pass: string, prefix: string, count: number): Promise<void> {
  const s = await v.unlockVault(pass, IT);
  await v.saveItems(s, Array.from({ length: count }, (_, i) => item(`${prefix}${i}`, i)));
  await contact.setContact(s, { name: 'Arta', phone: '+383 44 000 111' });
  await prefs.setSecure(s, 'roots', { '@someone': 'Someone' });
  await prefs.setSecure(s, 'petals', [{ date: '2026-12-09', mood: 3 }]);
  await prefs.setSecure(s, 'guided', true);
}

async function twoSpaces(items = 3): Promise<Profile> {
  const p = await newProfile();
  await setUp(p, true);
  await fill(p, MAIN_PASS, 'main', items);
  await fill(p, SAFETY_PASS, 'safety', items);
  return p;
}

const idsIn = async ({ v }: Profile, pass: string) => (await v.listItems(await v.unlockVault(pass, IT))).map((i) => i.id).sort();

// ---- What someone who copies the storage sees ------------------------------------------

interface StoredRecord { store: string; key: string; value: unknown }

async function dump({ v }: Profile): Promise<StoredRecord[]> {
  const d = await v.db();
  const out: StoredRecord[] = [];
  for (const store of d.objectStoreNames) {
    const keys = await d.getAllKeys(store);
    const values: unknown[] = await d.getAll(store);
    keys.forEach((k, i) => out.push({ store, key: String(k), value: values[i] }));
  }
  return out;
}

const asBytes = (value: unknown): Uint8Array | undefined =>
  value instanceof Uint8Array ? value : value instanceof ArrayBuffer ? new Uint8Array(value) : undefined;
const sizeOf = (value: unknown): number => asBytes(value)?.length ?? JSON.stringify(value).length;
const asText = (value: unknown): string => {
  const bytes = asBytes(value);
  return bytes ? Buffer.from(bytes).toString('latin1') : JSON.stringify(value);
};
const shape = (records: StoredRecord[]) => records.map((r) => `${r.store}/${r.key}: ${sizeOf(r.value)}`).sort();

/** Everything except the plant app's own data and the code word hash. */
const vaultRecords = (records: StoredRecord[]) =>
  records.filter((r) => r.store !== 'plants' && !(r.store === 'prefs' && ['tag', 'seeded'].includes(r.key)));

/** Chi-squared of the byte counts: about 255 for random bytes, with a deviation of about 23. */
function chiSquared(bytes: Uint8Array): number {
  const counts = new Array<number>(256).fill(0);
  for (const b of bytes) counts[b]!++;
  const expected = bytes.length / 256;
  return counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock('../src/state/vault');
  vi.doUnmock('../src/state/prefs');
});

// ---------------------------------------------------------------------------------------

describe('a copy of the storage', () => {
  const dumps: Record<string, StoredRecord[]> = {};
  const backupSizes: Record<string, number> = {};

  // Built outside the tests, so a broken setup is an error and never counts as a "known failure".
  beforeAll(async () => {
    const fresh = await newProfile();
    const empty = await newProfile();
    await setUp(empty, false);
    const many = await newProfile();
    await setUp(many, false);
    await fill(many, MAIN_PASS, 'main', 200);
    const two = await twoSpaces();
    for (const [name, p] of Object.entries({ fresh, empty, many, two })) {
      dumps[name] = await dump(p);
      backupSizes[name] = sizeOf(await p.v.exportBackup());
    }
  }, 60_000);

  it('has the same stores, keys, number of records and record sizes in all four cases', () => {
    const expected = shape(dumps.fresh!);
    for (const name of ['empty', 'many', 'two']) expect(shape(dumps[name]!), name).toEqual(expected);
  });

  it('never names a space and never shows item text', () => {
    for (const [name, records] of Object.entries(dumps)) {
      for (const r of records) {
        const text = `${r.key} ${asText(r.value)}`;
        for (const word of ['soil2', 'decoy', 'space', ITEM_TEXT]) {
          // A plain boolean, because printing a whole record would flood the output.
          expect(text.includes(word), `${name}: ${r.store}/${r.key} contains "${word}"`).toBe(false);
        }
      }
    }
  });

  it('looks like random bytes, in used and unused regions', () => {
    for (const [name, records] of Object.entries(dumps)) {
      const vault = vaultRecords(records);
      expect(vault.length, `${name}: number of vault records`).toBeGreaterThan(0);
      for (const r of vault) {
        const bytes = asBytes(r.value);
        expect(bytes !== undefined, `${name}: ${r.store}/${r.key} is stored as raw bytes`).toBe(true);
        expect(chiSquared(bytes!), `${name}: ${r.store}/${r.key}`).toBeLessThan(450);
      }
    }
  });

  it('gives backups of the same size in all four cases', () => {
    expect(new Set(Object.values(backupSizes)).size, JSON.stringify(backupSizes)).toBe(1);
  });
});

describe('unlocking', () => {
  let one: Profile;
  let two: Profile;
  beforeAll(async () => {
    one = await newProfile();
    await setUp(one, false);
    two = await twoSpaces(1);
  });

  // Counted, not timed: timing tests are unreliable.
  it('derives exactly two keys for the main, safety and wrong passphrase', async () => {
    const derive = vi.spyOn(globalThis.crypto.subtle, 'deriveKey');
    const count = async (p: Profile, pass: string) => {
      derive.mockClear();
      await p.v.unlockVault(pass, IT).catch((e: unknown) => {
        if (!(e instanceof p.v.WrongPassphraseError)) throw e;
      });
      return derive.mock.calls.length;
    };
    expect({
      'one space, main': await count(one, MAIN_PASS),
      'one space, wrong': await count(one, 'wrong passphrase'),
      'two spaces, main': await count(two, MAIN_PASS),
      'two spaces, safety': await count(two, SAFETY_PASS),
      'two spaces, wrong': await count(two, 'wrong passphrase'),
    }).toEqual({
      'one space, main': 2, 'one space, wrong': 2, 'two spaces, main': 2, 'two spaces, safety': 2, 'two spaces, wrong': 2,
    });
  });
});

describe('the Settings screen', () => {
  const sections: Record<string, string[]> = {};

  async function sectionsFor(session: Session): Promise<string[]> {
    vi.resetModules();
    vi.doMock('../src/state/vault', () => ({
      useVault: () => ({ session, items: [], lock: () => {}, refresh: async () => {} }),
    }));
    vi.doMock('../src/state/prefs', () => ({
      usePrefs: () => ({ textSize: 'normal', theme: 'system', contrast: false, reduceMotion: false, shakeToLeave: false, set: () => {} }),
    }));
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { I18nProvider } = await import('../src/i18n');
    const { Settings } = await import('../src/vault/Settings');
    const html = renderToStaticMarkup(createElement(I18nProvider, null, createElement(Settings)));
    return [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map((m) => m[1]!);
  }

  beforeAll(async () => {
    const { v } = await twoSpaces(1);
    const main = await v.unlockVault(MAIN_PASS, IT);
    const safety = await v.unlockVault(SAFETY_PASS, IT);
    sections.main = await sectionsFor(main);
    sections.safety = await sectionsFor(safety);
  });

  it('is really rendered by this test', () => {
    expect(sections.main!.length).toBeGreaterThan(3);
    expect(sections.safety!.length).toBeGreaterThan(3);
  });

  it('shows the same sections in both spaces', () => {
    expect(sections.safety).toEqual(sections.main);
  });
});

describe('"Delete everything"', () => {
  it('in the safety space, keeps every item of the main space', async () => {
    const p = await twoSpaces();
    await p.v.wipeVault(await p.v.unlockVault(SAFETY_PASS, IT));
    expect(await idsIn(p, MAIN_PASS)).toEqual(['main0', 'main1', 'main2']);
  });

  it('in the main space, keeps every item of the safety space', async () => {
    const p = await twoSpaces();
    await p.v.wipeVault(await p.v.unlockVault(MAIN_PASS, IT));
    expect(await idsIn(p, SAFETY_PASS)).toEqual(['safety0', 'safety1', 'safety2']);
  });

  it('leaves storage that looks like a fresh install, even when the other space is in use', async () => {
    const fresh = shape(await dump(await newProfile()));
    const p = await twoSpaces();
    await p.v.wipeVault(await p.v.unlockVault(SAFETY_PASS, IT));
    expect(shape(await dump(p))).toEqual(fresh);
  });
});

describe('evidence is never lost silently', () => {
  it('a full region refuses the save and keeps all existing items', async () => {
    const p = await newProfile();
    await setUp(p, false);
    const s = await p.v.unlockVault(MAIN_PASS, IT);
    const file = { name: 'a.png', mime: 'image/png', dataB64: 'A'.repeat(1_000_000) };
    const saved: string[] = [];
    let refused = false;
    const problems: unknown[] = [];
    p.v.onSaveResult((problem) => problems.push(problem));
    // 40 MB in total, well over the 24 MB of one region.
    for (let i = 0; i < 40 && !refused; i++) {
      const id = `big${String(i).padStart(2, '0')}`;
      try {
        await p.v.saveItem(s, item(id, i, { file }));
        saved.push(id);
      } catch {
        refused = true;
      }
    }
    expect(await idsIn(p, MAIN_PASS)).toEqual(saved);
    expect(refused, 'a save was refused').toBe(true);
    expect(problems.at(-1)).toBe('full'); // and the app is told, so it can warn her
  }, 60_000);

  it('an interrupted save leaves the old state readable', async () => {
    const p = await twoSpaces();
    const s = await p.v.unlockVault(MAIN_PASS, IT);
    const realPut = IDBObjectStore.prototype.put;
    let interruptions = 0;
    // Interrupt the save at its first write, then at its second, and so on until it gets through.
    for (let allowed = 0; ; allowed++) {
      let writes = 0;
      const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
        const request = realPut.apply(this, args);
        if (writes++ === allowed) this.transaction.abort();
        return request;
      });
      const ok = await p.v.saveItem(s, item('new', 9)).then(() => true, () => false);
      put.mockRestore();
      if (ok) break;
      interruptions++;
      expect(await idsIn(p, MAIN_PASS), `interrupted at write ${allowed + 1}`).toEqual(['main0', 'main1', 'main2']);
      expect(await idsIn(p, SAFETY_PASS)).toEqual(['safety0', 'safety1', 'safety2']);
    }
    expect(interruptions).toBeGreaterThan(0);
    expect(await idsIn(p, MAIN_PASS)).toEqual(['main0', 'main1', 'main2', 'new']);
  });
});

describe('the source code', () => {
  it('has no passphrase input that a browser would offer to save', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
    const inputs = files.flatMap((f) => readFileSync(join('src', f), 'utf8').match(/<input[^>]*type="password"[^>]*/g) ?? []);
    expect(inputs.length).toBeGreaterThan(0);
    for (const input of inputs) expect(input).toContain('autoComplete="one-time-code"');
  });


  it('does not know which space is the real one', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(tsx?|css)$/.test(f));
    expect(files.filter((f) => readFileSync(join('src', f), 'utf8').includes('decoy'))).toEqual([]);
  });
});
