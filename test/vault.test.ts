import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toB64 } from '../src/lib/encoding';
import type { EvidenceItem } from '../src/lib/types';

// Each test gets a fresh database and a fresh module (the module caches its connection).
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
});

const item = (id: string, text: string): EvidenceItem => ({
  id,
  content: { kind: 'message', platform: 'instagram', occurredAt: '2026-12-01T10:00:00.000Z', text },
  seal: { record: { v: 1, index: 0, savedAt: '', contentHash: '', prev: '' }, sealHash: '', signature: '' },
});

const IT = 1000; // fast key derivation for tests

const NEW = { iterations: IT };
const texts = (items: EvidenceItem[]) => items.map((i) => i.content.text).sort();

/** A new device: an empty database and a fresh copy of the module. */
async function newDevice() {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  return import('../src/lib/vault');
}

describe('safety passphrase', () => {
  const both = { safety: 'safety passphrase', iterations: IT };

  it('opens a separate, empty space, and neither space can see the other', async () => {
    const v = await import('../src/lib/vault');
    const main = await v.createVault('main passphrase', both);
    await v.saveItem(main, item('a', 'real evidence'));

    const safety = await v.unlockVault('safety passphrase', IT);
    expect(await v.listItems(safety)).toEqual([]);
    await v.saveItem(safety, item('b', 'harmless'));
    expect(texts(await v.listItems(safety))).toEqual(['harmless']);
    expect(texts(await v.listItems(await v.unlockVault('main passphrase', IT)))).toEqual(['real evidence']);
    // Nothing in an open space says which one it is.
    expect(Object.keys(safety).sort()).toEqual(Object.keys(main).sort());
  });

  it('never greets with the welcome guide, which would show it was not used before', async () => {
    const v = await import('../src/lib/vault');
    const main = await v.createVault('main passphrase', both);
    expect(await v.readSetting(await v.unlockVault('safety passphrase', IT), v.GUIDE_SEEN)).toBe(true);
    expect(await v.readSetting(main, v.GUIDE_SEEN)).toBeUndefined();
  });

  it('must differ from the main passphrase, and a refusal erases nothing', async () => {
    const v = await import('../src/lib/vault');
    const s = await v.createVault('main passphrase', NEW);
    await v.saveItem(s, item('a', 'evidence'));
    await expect(v.createVault('same one', { safety: 'same one', iterations: IT })).rejects.toBeInstanceOf(v.SamePassphraseError);
    expect(texts(await v.listItems(await v.unlockVault('main passphrase', IT)))).toEqual(['evidence']);
  });

  it.each([['safety passphrase', 'main passphrase'], ['main passphrase', 'safety passphrase']])(
    '"delete everything" after opening with the %s keeps the other space',
    async (erased, kept) => {
      const v = await import('../src/lib/vault');
      await v.createVault('main passphrase', { ...both, codeWord: 'fern' });
      await v.saveItem(await v.unlockVault(erased, IT), item('x', 'gone'));
      await v.saveItem(await v.unlockVault(kept, IT), item('y', 'kept'));
      await v.wipeVault(await v.unlockVault(erased, IT));
      await expect(v.unlockVault(erased, IT)).rejects.toBeInstanceOf(v.WrongPassphraseError);
      expect(texts(await v.listItems(await v.unlockVault(kept, IT)))).toEqual(['kept']);
      expect(await v.isCodeWord('fern')).toBe(true); // shared, so it stays
    },
  );

  it('is gone after setting up again without one, together with its items', async () => {
    const v = await import('../src/lib/vault');
    await v.createVault('main passphrase', both);
    await v.createVault('main passphrase', NEW);
    await expect(v.unlockVault('safety passphrase', IT)).rejects.toBeInstanceOf(v.WrongPassphraseError);
    expect(await v.listItems(await v.unlockVault('main passphrase', IT))).toEqual([]);
  });
});

describe('storage before setup', () => {
  it('gives the same error for every passphrase, whether or not anything was set up', async () => {
    const v = await import('../src/lib/vault');
    await expect(v.unlockVault('any passphrase', IT)).rejects.toBeInstanceOf(v.WrongPassphraseError);
  });

  it('counts as untouched only until the first launch of Sprout', async () => {
    const v = await import('../src/lib/vault');
    expect(await v.isUntouched()).toBe(true);
    await v.prepareStorage();
    expect(await v.isUntouched()).toBe(false);
  });

  it('stores the default code word, but never over one she chose at the same time', async () => {
    const v = await import('../src/lib/vault');
    await Promise.all([v.prepareStorage(), v.setCodeWord('fern')]);
    expect(await v.isCodeWord('fern')).toBe(true);
    const other = await newDevice();
    await other.prepareStorage();
    expect(await other.getPref('tag')).toBeDefined();
    expect(await other.isCodeWord('moonflower')).toBe(true);
  });

  it('deletes a version 1 vault on upgrade and keeps the plants and the code word', async () => {
    const old = await openDB('sprout-garden', 1, {
      upgrade(d) {
        d.createObjectStore('plants', { keyPath: 'id' });
        d.createObjectStore('prefs');
        d.createObjectStore('seeds', { keyPath: 'id' });
      },
    });
    await old.put('plants', { id: 'p1', name: 'Basil', createdAt: '2026-12-01' });
    for (const k of ['seeded', 'tag', 'soil', 'soil2', 'leaf2', 'roots']) await old.put('prefs', 'x', k);
    await old.put('seeds', { id: 'a', space: 'soil2' });
    old.close();

    const v = await import('../src/lib/vault');
    const d = await v.db();
    expect([...d.objectStoreNames]).toEqual(['beds', 'plants', 'prefs']);
    expect(await d.getAllKeys('prefs')).toEqual(['seeded', 'tag']);
    expect((await v.listPlants()).map((p) => p.name)).toEqual(['Basil']);
  });
});

describe('items', () => {
  it('come back exactly as saved, with their images, notes and settings', async () => {
    const v = await import('../src/lib/vault');
    const s = await v.createVault('main passphrase', NEW);
    const full: EvidenceItem = {
      ...item('a', 'Të kam parë 👀'),
      note: 'saw it at 19:00',
      file: { name: 'a.png', mime: 'image/png', dataB64: toB64(crypto.getRandomValues(new Uint8Array(50_001))) },
      redacted: { mime: 'image/png', dataB64: toB64(crypto.getRandomValues(new Uint8Array(20_000))) },
    };
    const { file: _file, ...onlyRedacted } = { ...full, id: 'b' };
    await v.saveItems(s, [full, onlyRedacted, item('c', 'plain')]);
    const got = new Map((await v.listItems(s)).map((i) => [i.id, i]));
    expect(got.get('a')).toEqual(full);
    expect(got.get('b')).toEqual(onlyRedacted);
    expect(got.get('c')).toEqual(item('c', 'plain'));
    await v.deleteItem(s, 'a');
    expect((await v.listItems(s)).map((i) => i.id).sort()).toEqual(['b', 'c']);
  });
});

describe('encrypted backup', () => {
  it('restores both spaces, their settings and the code word on a new device', async () => {
    let v = await import('../src/lib/vault');
    const s = await v.createVault('main passphrase', { safety: 'safety passphrase', codeWord: 'fern', iterations: IT });
    await v.saveItems(s, [item('a', 'first'), item('b', 'second')]);
    await v.saveItem(await v.unlockVault('safety passphrase', IT), item('c', 'harmless'));
    const contact = await import('../src/lib/contact');
    const secure = await import('../src/lib/securePrefs');
    await contact.setContact(s, { name: 'Arta', phone: '+383 44 000 111' });
    await secure.setSecure(s, 'petals', [{ date: '2026-12-09', mood: 3 }]);
    const backup = await v.exportBackup();
    expect(backup.length).toBe(v.BACKUP_BYTES);
    const raw = Buffer.from(backup).toString('latin1');
    for (const word of ['first', 'harmless', 'Arta', 'petals', 'fern']) expect(raw.includes(word), word).toBe(false);

    v = await newDevice();
    await v.importBackup(backup);
    const restored = await v.unlockVault('main passphrase', IT);
    expect(texts(await v.listItems(restored))).toEqual(['first', 'second']);
    expect(texts(await v.listItems(await v.unlockVault('safety passphrase', IT)))).toEqual(['harmless']);
    expect(await v.isCodeWord('fern')).toBe(true);
    expect((await (await import('../src/lib/contact')).getContact(restored))?.name).toBe('Arta');
    expect(await (await import('../src/lib/securePrefs')).getSecure(restored, 'petals', [])).toHaveLength(1);
  });

  it('rejects other files before erasing anything', async () => {
    const v = await import('../src/lib/vault');
    const s = await v.createVault('main passphrase', NEW);
    await v.saveItem(s, item('a', 'evidence'));
    const wrongStart = await v.exportBackup();
    wrongStart[0]! ^= 1;
    for (const bad of [new Uint8Array(0), new TextEncoder().encode('{"hello":1}'), wrongStart, (await v.exportBackup()).slice(1)]) {
      await expect(v.importBackup(bad)).rejects.toBeInstanceOf(v.BadBackupError);
    }
    expect(texts(await v.listItems(await v.unlockVault('main passphrase', IT)))).toEqual(['evidence']);
  });

  it('opens nothing when a restore is interrupted, and can be repeated', async () => {
    let v = await import('../src/lib/vault');
    const s = await v.createVault('main passphrase', NEW);
    await v.saveItem(s, item('a', 'evidence'));
    const backup = await v.exportBackup();

    v = await newDevice();
    await v.createVault('other passphrase', NEW);
    const realPut = IDBObjectStore.prototype.put;
    let writes = 0;
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++writes > 100) throw new DOMException('no', 'QuotaExceededError');
      return realPut.apply(this, args);
    });
    await expect(v.importBackup(backup)).rejects.toThrow();
    put.mockRestore();
    for (const pass of ['main passphrase', 'other passphrase']) {
      await expect(v.unlockVault(pass, IT), pass).rejects.toBeInstanceOf(v.WrongPassphraseError);
    }
    await v.importBackup(backup);
    expect(texts(await v.listItems(await v.unlockVault('main passphrase', IT)))).toEqual(['evidence']);
  });
});
