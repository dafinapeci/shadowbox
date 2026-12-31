import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as c from '../src/lib/container';

const IT = 1000; // fast key derivation for tests

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const open = () => openDB<c.ContainerSchema>('test', 1, { upgrade: (d) => c.createContainerStore(d) });
async function withSpaces(safety?: string) {
  const d = await open();
  const [main] = await c.createSpaces(d, 'main pass', safety, IT);
  return { d, main: main! };
}

const bytes = (n: number, fill = 7) => new Uint8Array(n).fill(fill);
const entry = (id: string, n = 100, fill = 7): c.Entry => ({ id, data: bytes(n, fill) });
const ids = async (d: c.ContainerDb, s: c.Space) => (await c.listEntries(d, s)).map((e) => e.id).sort();
const shape = async (d: c.ContainerDb) => {
  const keys = await d.getAllKeys(c.STORE);
  const values = await d.getAll(c.STORE);
  return keys.map((k, i) => `${k}: ${values[i]!.length}`);
};
/** The keys of the records that differ between now and an earlier copy. */
const copy = async (d: c.ContainerDb) => {
  const values = await d.getAll(c.STORE);
  return new Map((await d.getAllKeys(c.STORE)).map((k, i) => [k, Buffer.from(values[i]!).toString('latin1')]));
};
const changed = (x: Map<string, string>, y: Map<string, string>) => [...y].filter(([k, v]) => x.get(k) !== v).map(([k]) => k);

describe('regions', () => {
  it('are created with fixed sizes', async () => {
    const d = await open();
    await c.ensureRegions(d);
    const expected = c.REGIONS.flatMap((r) => [
      ...Array.from({ length: c.CHUNKS }, (_, n) => `${c.chunkKey(r, n)}: ${c.CHUNK_BYTES}`),
      `${c.headerKey(r)}: ${c.HEADER_BYTES}`,
    ]);
    expect(await shape(d)).toEqual(expected.sort());
  });

  it('are finished after an interruption, without touching what exists', async () => {
    const d = await open();
    await c.createSpaces(d, 'main pass', undefined, IT);
    const before = await copy(d);
    const missing = ['a/005', 'b/383', 'b/200'];
    for (const k of missing) await d.delete(c.STORE, k);
    await c.ensureRegions(d);
    const after = await copy(d);
    expect(after.size).toBe(before.size);
    expect(changed(before, after).sort()).toEqual([...missing].sort());
  });

  it('look the same whatever they hold', async () => {
    const fresh = await open();
    await c.ensureRegions(fresh);
    const expected = await shape(fresh);

    globalThis.indexedDB = new IDBFactory();
    const { d, main } = await withSpaces('safety pass');
    expect(await shape(d)).toEqual(expected);
    await c.putEntries(d, main, Array.from({ length: 200 }, (_, i) => entry(`i${i}`, 3000)));
    await c.setSetting(d, main, 'roots', { a: 'b' });
    expect(await shape(d)).toEqual(expected);
    await c.eraseSpace(d, main);
    expect(await shape(d)).toEqual(expected);
  });

  it('look random in every record, used or not', async () => {
    const { d, main } = await withSpaces();
    await c.putEntries(d, main, [entry('zeros', 5 * c.CHUNK_DATA, 0)]);
    for (const [i, record] of (await d.getAll(c.STORE)).entries()) {
      const counts = new Array<number>(256).fill(0);
      for (const b of record) counts[b]!++;
      const expected = record.length / 256;
      expect(counts.reduce((sum, n) => sum + (n - expected) ** 2 / expected, 0), `record ${i}`).toBeLessThan(450);
    }
  });
});

describe('opening a space', () => {
  it('works for both passphrases, and the spaces are separate', async () => {
    const { d, main } = await withSpaces('safety pass');
    const safety = await c.openSpace(d, 'safety pass', IT);
    expect(safety.region).not.toBe(main.region);
    await c.putEntries(d, main, [entry('m')]);
    await c.putEntries(d, safety, [entry('s')]);
    const again = await c.openSpace(d, 'main pass', IT);
    expect(await ids(d, again)).toEqual(['m']);
    expect(again.publicJwk).toEqual(main.publicJwk);
    expect(await ids(d, safety)).toEqual(['s']);
  });

  it('does the same work for every passphrase', async () => {
    const { d } = await withSpaces('safety pass');
    const derive = vi.spyOn(crypto.subtle, 'deriveKey');
    const decrypt = vi.spyOn(crypto.subtle, 'decrypt');
    for (const pass of ['main pass', 'safety pass', 'wrong pass']) {
      derive.mockClear();
      decrypt.mockClear();
      await c.openSpace(d, pass, IT).catch(() => {});
      expect([derive.mock.calls.length, decrypt.mock.calls.length], pass).toEqual([2, 2]);
    }
  });

  it('gives one kind of error, also on a fresh install', async () => {
    const fresh = await open();
    await expect(c.openSpace(fresh, 'any pass', IT)).rejects.toBeInstanceOf(c.WrongPassphraseError);
    await c.createSpaces(fresh, 'main pass', 'safety pass', IT);
    await expect(c.openSpace(fresh, 'any pass', IT)).rejects.toBeInstanceOf(c.WrongPassphraseError);
  });

  it('uses either region for the main passphrase', async () => {
    const d = await open();
    const random = vi.spyOn(crypto, 'getRandomValues');
    const real = random.getMockImplementation() ?? Object.getPrototypeOf(crypto).getRandomValues;
    const regions: string[] = [];
    for (const pick of [0, 1]) {
      random.mockImplementation(((a: Uint8Array) => (a.length === 1 ? a.fill(pick) : real.call(crypto, a))) as typeof crypto.getRandomValues);
      regions.push((await c.createSpaces(d, 'main pass', undefined, IT))[0]!.region);
    }
    expect(regions).toEqual(['a', 'b']);
  });

  it('refuses a safety passphrase equal to the main one, before erasing anything', async () => {
    const { d, main } = await withSpaces();
    await c.putEntries(d, main, [entry('m')]);
    await expect(c.createSpaces(d, 'same pass', 'same pass', IT)).rejects.toBeInstanceOf(c.SamePassphraseError);
    expect(await ids(d, await c.openSpace(d, 'main pass', IT))).toEqual(['m']);
  });
});

describe('entries', () => {
  it('come back exactly, small and large, also after an edit', async () => {
    const { d, main } = await withSpaces();
    const big = crypto.getRandomValues(new Uint8Array(60_000));
    const large = new Uint8Array(4 * 60_000);
    for (let i = 0; i < 4; i++) large.set(big, i * 60_000);
    await c.putEntries(d, main, [entry('small', 10), { id: 'large', data: large }, entry('exact', c.CHUNK_DATA), entry('empty', 0)]);
    await c.putEntries(d, main, [entry('small', 500, 9)]);
    const got = new Map((await c.listEntries(d, main)).map((e) => [e.id, e.data]));
    expect(got.size).toBe(4);
    expect(got.get('small')).toEqual(bytes(500, 9));
    expect(Buffer.compare(got.get('large')!, large)).toBe(0);
    expect(got.get('exact')!.length).toBe(c.CHUNK_DATA);
    expect(got.get('empty')!.length).toBe(0);
  });

  it('share chunks when small: a full chat import of 501 items fits easily', async () => {
    const { d, main } = await withSpaces();
    const before = await copy(d);
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    await c.putEntries(d, main, Array.from({ length: 501 }, (_, i) => entry(`i${i}`, 2000)));
    const writes = put.mock.calls.map((call) => call[1]);
    expect(writes.filter((k) => k === c.chunkKey(main.region, 0))).toHaveLength(1); // the index, once
    expect(changed(before, await copy(d)).length).toBeLessThan(20);
    expect(await ids(d, main)).toHaveLength(501);
  });

  it('keep working when the index needs more than one chunk, and when it shrinks again', async () => {
    const { d, main } = await withSpaces();
    const many = Array.from({ length: 4000 }, (_, i) => entry(`0123456789abcdef0123-${i}`, 20, i % 256));
    await c.putEntries(d, main, many);
    await c.setSetting(d, main, 'petals', 'x'.repeat(100_000));
    expect((await c.listEntries(d, main)).every((e, i) => e.data.length === 20 && e.data[0] === i % 256)).toBe(true);
    expect((await c.getSetting<string>(d, main, 'petals'))!.length).toBe(100_000);
    await c.setSetting(d, main, 'petals', undefined);
    await c.putEntries(d, main, [entry('last')]);
    expect(await ids(d, main)).toHaveLength(4001);
    expect(await c.getSetting(d, main, 'petals')).toBeUndefined();
  }, 20_000);

  it('are gone from storage after a delete, and neighbours in the same chunk stay', async () => {
    const { d, main } = await withSpaces();
    await c.putEntries(d, main, [entry('one', 100, 1), entry('two', 100, 2), entry('large', 3 * c.CHUNK_DATA, 3)]);
    const before = await copy(d);
    await c.deleteEntry(d, main, 'one');
    await c.deleteEntry(d, main, 'large');
    const after = await copy(d);
    expect(changed(before, after)).toHaveLength(5); // the index, the shared chunk and three refilled ones
    expect(await c.listEntries(d, main)).toEqual([entry('two', 100, 2)]);
    // Of all chunks, only the index and the shared one still open with the key.
    let opened = 0;
    for (let n = 0; n < c.CHUNKS; n++) {
      const key = c.chunkKey(main.region, n);
      const box = (await d.get(c.STORE, key))!;
      const plain = await crypto.subtle
        .decrypt({ name: 'AES-GCM', iv: box.slice(0, 12), additionalData: new TextEncoder().encode(key) }, main.key, box.slice(12))
        .catch(() => undefined);
      if (plain) {
        opened++;
        if (n > 0) expect(new Uint8Array(plain).includes(1)).toBe(false);
      }
    }
    expect(opened).toBe(2);
  });

  it('match a simple model after many random changes', async () => {
    const { d, main } = await withSpaces();
    const model = new Map<string, Uint8Array>();
    let seed = 42;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let step = 0; step < 150; step++) {
      const id = `i${rnd(25)}`;
      if (rnd(3) === 0) {
        await c.deleteEntry(d, main, id);
        model.delete(id);
      } else {
        const batch = [id, `i${rnd(25)}`].map((x) => entry(x, rnd(4) === 0 ? rnd(200_000) : rnd(5000), rnd(256)));
        await c.putEntries(d, main, batch);
        for (const e of batch) model.set(e.id, e.data);
      }
    }
    const got = new Map((await c.listEntries(d, main)).map((e) => [e.id, e.data]));
    expect([...got.keys()].sort()).toEqual([...model.keys()].sort());
    for (const [id, data] of model) expect(Buffer.compare(got.get(id)!, data), id).toBe(0);
  }, 30_000);
});

describe('evidence is never lost silently', () => {
  it('refuses a save that does not fit, all of it, and has room again after a delete', async () => {
    const { d, main } = await withSpaces();
    await c.putEntries(d, main, [entry('keep')]);
    const block = 10 * 1024 * 1024;
    await c.putEntries(d, main, [entry('big1', block), entry('big2', block)]);
    const before = await copy(d);
    await expect(c.putEntries(d, main, [entry('small'), entry('big3', block)])).rejects.toBeInstanceOf(c.RegionFullError);
    await expect(c.putEntries(d, main, [entry('keep', 2 * block)])).rejects.toBeInstanceOf(c.RegionFullError);
    expect(changed(before, await copy(d))).toEqual([]);
    expect(await ids(d, main)).toEqual(['big1', 'big2', 'keep']);
    await c.deleteEntry(d, main, 'big1');
    await c.putEntries(d, main, [entry('big3', block)]);
    expect(await ids(d, main)).toEqual(['big2', 'big3', 'keep']);
  }, 20_000);

  it.each(['aborts', 'throws'])('keeps the old state when any write of a save %s', async (how) => {
    const { d, main } = await withSpaces();
    await c.putEntries(d, main, [entry('old', 2 * c.CHUNK_DATA)]);
    const realPut = IDBObjectStore.prototype.put;
    let interruptions = 0;
    for (let allowed = 0; ; allowed++) {
      let writes = 0;
      const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
        const stop = writes++ === allowed;
        if (stop && how === 'throws') throw new DOMException('no', 'DataError');
        const request = realPut.apply(this, args);
        if (stop) this.transaction.abort();
        return request;
      });
      const before = await copy(d);
      const ok = await c.putEntries(d, main, [entry('new', 2 * c.CHUNK_DATA)]).then(() => true, () => false);
      put.mockRestore();
      if (ok) break;
      interruptions++;
      expect(changed(before, await copy(d))).toEqual([]);
    }
    expect(interruptions).toBe(3); // two chunks and the index
    expect(await ids(d, main)).toEqual(['new', 'old']);
  });

  it('keeps every item when saves run at the same time, also from two tabs', async () => {
    const { d, main } = await withSpaces();
    // A second copy of the module has its own queue, like a second tab.
    vi.resetModules();
    const tab2 = await import('../src/lib/container');
    const d2 = await open();
    const space2 = await tab2.openSpace(d2, 'main pass', IT);
    await Promise.all(Array.from({ length: 10 }, (_, i) => [
      c.putEntries(d, main, [entry(`x${i}`)]),
      tab2.putEntries(d2, space2, [entry(`y${i}`)]),
    ]).flat());
    expect(await ids(d, main)).toHaveLength(20);
  });

  it('refuses a save into a space that was erased in another tab', async () => {
    const { d, main } = await withSpaces();
    const stale = await c.openSpace(d, 'main pass', IT);
    await c.eraseSpace(d, main);
    await expect(c.putEntries(d, stale, [entry('late')])).rejects.toThrow();
  });

  it('notices chunks that were swapped', async () => {
    const { d, main } = await withSpaces();
    await c.putEntries(d, main, [entry('one', c.CHUNK_DATA, 1), entry('two', c.CHUNK_DATA, 2)]);
    const [k1, k2] = [c.chunkKey(main.region, 1), c.chunkKey(main.region, 2)];
    const [v1, v2] = [(await d.get(c.STORE, k1))!, (await d.get(c.STORE, k2))!];
    await d.put(c.STORE, v2, k1);
    await d.put(c.STORE, v1, k2);
    await expect(c.listEntries(d, main)).rejects.toThrow();
  });
});

describe('erasing', () => {
  it('refills every record of one space and leaves the other as it was', async () => {
    const { d, main } = await withSpaces('safety pass');
    const safety = await c.openSpace(d, 'safety pass', IT);
    await c.putEntries(d, main, [entry('m')]);
    await c.putEntries(d, safety, [entry('s')]);
    const before = await copy(d);
    await c.eraseSpace(d, main);
    const diff = changed(before, await copy(d));
    expect(diff).toHaveLength(c.CHUNKS + 1);
    expect(diff.every((k) => k.startsWith(`${main.region}/`))).toBe(true);
    await expect(c.openSpace(d, 'main pass', IT)).rejects.toBeInstanceOf(c.WrongPassphraseError);
    expect(await ids(d, await c.openSpace(d, 'safety pass', IT))).toEqual(['s']);
  });

  it('leaves nothing that opens when a new setup is interrupted, and setup can run again', async () => {
    const { d } = await withSpaces('safety pass');
    const realPut = IDBObjectStore.prototype.put;
    let writes = 0;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++writes > 50) throw new DOMException('no', 'QuotaExceededError');
      return realPut.apply(this, args);
    });
    await expect(c.createSpaces(d, 'new pass', undefined, IT)).rejects.toThrow();
    put.mockRestore();
    for (const pass of ['main pass', 'safety pass', 'new pass']) {
      await expect(c.openSpace(d, pass, IT), pass).rejects.toBeInstanceOf(c.WrongPassphraseError);
    }
    await c.createSpaces(d, 'new pass', undefined, IT);
    expect(await ids(d, await c.openSpace(d, 'new pass', IT))).toEqual([]);
  });

  it('setting up again replaces every record of both regions', async () => {
    const { d } = await withSpaces('safety pass');
    const before = await copy(d);
    await c.createSpaces(d, 'new pass', undefined, IT);
    expect(changed(before, await copy(d))).toHaveLength(2 * (c.CHUNKS + 1));
    for (const old of ['main pass', 'safety pass']) {
      await expect(c.openSpace(d, old, IT)).rejects.toBeInstanceOf(c.WrongPassphraseError);
    }
  });
});
