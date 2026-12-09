import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('safety passphrase', () => {
  it('opens a separate, empty space that cannot see the real evidence', async () => {
    const v = await import('../src/lib/vault');
    const real = await v.createVault('real passphrase', IT);
    await v.saveItem(real, item('a', 'real evidence'));
    await v.setSafetyPassphrase('decoy passphrase', IT);

    const decoy = await v.unlockVault('decoy passphrase');
    expect(decoy.decoy).toBe(true);
    expect(await v.listItems(decoy)).toEqual([]);
    await v.saveItem(decoy, item('b', 'harmless'));
    expect((await v.listItems(decoy)).map((i) => i.id)).toEqual(['b']);

    const again = await v.unlockVault('real passphrase');
    expect(again.decoy).toBe(false);
    expect((await v.listItems(again)).map((i) => i.id)).toEqual(['a']);
  });

  it('must differ from the real passphrase', async () => {
    const v = await import('../src/lib/vault');
    await v.createVault('same one', IT);
    await expect(v.setSafetyPassphrase('same one', IT)).rejects.toBeInstanceOf(v.SamePassphraseError);
  });

  it('"delete everything" in the safety space keeps the real evidence', async () => {
    const v = await import('../src/lib/vault');
    const real = await v.createVault('real passphrase', IT);
    await v.saveItem(real, item('a', 'real evidence'));
    await v.setSafetyPassphrase('decoy passphrase', IT);
    const decoy = await v.unlockVault('decoy passphrase');
    await v.saveItem(decoy, item('b', 'harmless'));
    await v.wipeVault(decoy);
    expect(await v.listItems(await v.unlockVault('decoy passphrase'))).toEqual([]);
    expect((await v.listItems(await v.unlockVault('real passphrase'))).map((i) => i.id)).toEqual(['a']);
  });

  it('can be removed, and then only the real passphrase works', async () => {
    const v = await import('../src/lib/vault');
    await v.createVault('real passphrase', IT);
    await v.setSafetyPassphrase('decoy passphrase', IT);
    expect(await v.hasSafetyPassphrase()).toBe(true);
    await v.removeSafetyPassphrase();
    expect(await v.hasSafetyPassphrase()).toBe(false);
    await expect(v.unlockVault('decoy passphrase')).rejects.toBeInstanceOf(v.WrongPassphraseError);
  });
});

describe('encrypted backup', () => {
  it('restores on a new device and opens with the same passphrase', async () => {
    let v = await import('../src/lib/vault');
    const s = await v.createVault('real passphrase', IT);
    await v.saveItem(s, item('a', 'first'));
    await v.saveItem(s, item('b', 'second'));
    await v.setCodeWord('fern');
    const backup = JSON.parse(JSON.stringify(await v.exportBackup()));
    expect(JSON.stringify(backup)).not.toContain('first'); // still encrypted

    globalThis.indexedDB = new IDBFactory();
    vi.resetModules();
    v = await import('../src/lib/vault');
    expect(await v.vaultExists()).toBe(false);
    expect(await v.importBackup(backup)).toBe(2);
    const restored = await v.unlockVault('real passphrase');
    expect((await v.listItems(restored)).map((i) => i.content.text).sort()).toEqual(['first', 'second']);
    expect(await v.isCodeWord('fern')).toBe(true);
  });

  it('rejects other files and never overwrites an existing vault', async () => {
    const v = await import('../src/lib/vault');
    await expect(v.importBackup({ hello: 1 })).rejects.toBeInstanceOf(v.BadBackupError);
    await v.createVault('x passphrase', IT);
    const backup = await v.exportBackup();
    await expect(v.importBackup(backup)).rejects.toThrow('already exists');
  });
});

describe('backup includes per-space settings', () => {
  it('restores the trusted contact and check-ins too', async () => {
    let v = await import('../src/lib/vault');
    const s = await v.createVault('real passphrase', IT);
    const contact = await import('../src/lib/contact');
    const secure = await import('../src/lib/securePrefs');
    await contact.setContact(s, { name: 'Arta', phone: '+383 44 000 111' });
    await secure.setSecure(s, 'petals', [{ date: '2026-12-09', mood: 3 }]);
    const backup = JSON.parse(JSON.stringify(await v.exportBackup()));
    expect(JSON.stringify(backup)).not.toContain('Arta');

    globalThis.indexedDB = new IDBFactory();
    vi.resetModules();
    v = await import('../src/lib/vault');
    await v.importBackup(backup);
    const restored = await v.unlockVault('real passphrase');
    expect((await (await import('../src/lib/contact')).getContact(restored))?.name).toBe('Arta');
    expect(await (await import('../src/lib/securePrefs')).getSecure(restored, 'petals', [])).toHaveLength(1);
  });
});
