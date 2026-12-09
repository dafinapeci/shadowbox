// The encrypted vault in IndexedDB. The database and its stores have plant-app names,
// so someone looking at browser storage sees a garden, not evidence.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  PBKDF2_ITERATIONS, decryptJson, deriveKey, encryptJson, generateSigningKey,
  randomBytes, sha256Hex, type Sealed,
} from './crypto';
import { fromB64, toB64 } from './encoding';
import type { EvidenceItem } from './types';

export interface Plant {
  id: string;
  name: string;
  icon: string;
  everyDays: number;
  lastWatered: string;
  createdAt: string;
}

interface VaultMeta {
  salt: string;
  iterations: number;
  check: Sealed;
  keys: Sealed;
  createdAt: string;
}

interface SproutDB extends DBSchema {
  plants: { key: string; value: Plant };
  prefs: { key: string; value: unknown };
  seeds: { key: string; value: { id: string; box: Sealed; space?: string } };
}

const DB_NAME = 'sprout-garden';
let dbPromise: Promise<IDBPDatabase<SproutDB>> | undefined;

export function db(): Promise<IDBPDatabase<SproutDB>> {
  dbPromise ??= openDB<SproutDB>(DB_NAME, 1, {
    upgrade(d) {
      d.createObjectStore('plants', { keyPath: 'id' });
      d.createObjectStore('prefs');
      d.createObjectStore('seeds', { keyPath: 'id' });
    },
  });
  return dbPromise;
}

// ---- Disguise data ----------------------------------------------------------------

export async function listPlants(): Promise<Plant[]> {
  return (await (await db()).getAll('plants')).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function putPlant(p: Plant): Promise<void> {
  await (await db()).put('plants', p);
}
export async function deletePlant(id: string): Promise<void> {
  await (await db()).delete('plants', id);
}

export async function getPref<T>(key: string): Promise<T | undefined> {
  return (await (await db()).get('prefs', key)) as T | undefined;
}
export async function setPref(key: string, value: unknown): Promise<void> {
  await (await db()).put('prefs', value, key);
}

// ---- Code word (opens the vault from the disguise) --------------------------------

export const DEFAULT_CODE_WORD = 'moonflower';

const normaliseWord = (w: string) => w.trim().toLocaleLowerCase().normalize('NFKC');

export async function isCodeWord(word: string): Promise<boolean> {
  const stored = await getPref<{ salt: string; hash: string }>('tag');
  if (!stored) return normaliseWord(word) === DEFAULT_CODE_WORD;
  return (await sha256Hex(stored.salt + normaliseWord(word))) === stored.hash;
}

export async function setCodeWord(word: string): Promise<void> {
  const salt = toB64(randomBytes(16));
  await setPref('tag', { salt, hash: await sha256Hex(salt + normaliseWord(word)) });
}

// ---- Vault ------------------------------------------------------------------------
// 'soil' is the real vault. 'soil2' is the optional safety (duress) space: a second
// passphrase that opens an empty-looking vault, for when she is forced to unlock.
// Each space only ever decrypts its own rows, so neither can see the other.

export interface VaultSession {
  key: CryptoKey;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
  /** True when opened with the safety passphrase. */
  decoy: boolean;
}

const CHECK_TEXT = 'sprout-ok';
const MAIN = 'soil';
const DECOY = 'soil2';

export async function vaultExists(): Promise<boolean> {
  return (await getPref<VaultMeta>(MAIN)) !== undefined;
}

async function makeMeta(passphrase: string, iterations: number) {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt, iterations);
  const { privateJwk, publicJwk } = await generateSigningKey();
  const meta: VaultMeta = {
    salt: toB64(salt),
    iterations,
    check: await encryptJson(key, CHECK_TEXT),
    keys: await encryptJson(key, { privateJwk, publicJwk }),
    createdAt: new Date().toISOString(),
  };
  return { meta, key, privateJwk, publicJwk };
}

export async function createVault(passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<VaultSession> {
  const { meta, key, privateJwk, publicJwk } = await makeMeta(passphrase, iterations);
  await setPref(MAIN, meta);
  return { key, privateJwk, publicJwk, decoy: false };
}

export class WrongPassphraseError extends Error {}
export class SamePassphraseError extends Error {}

async function tryOpen(name: string, passphrase: string): Promise<VaultSession | undefined> {
  const meta = await getPref<VaultMeta>(name);
  if (!meta) return undefined;
  const key = await deriveKey(passphrase, fromB64(meta.salt), meta.iterations);
  try {
    if ((await decryptJson<string>(key, meta.check)) !== CHECK_TEXT) return undefined;
  } catch {
    return undefined;
  }
  const keys = await decryptJson<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey }>(key, meta.keys);
  return { key, ...keys, decoy: name === DECOY };
}

export async function unlockVault(passphrase: string): Promise<VaultSession> {
  if (!(await vaultExists())) throw new Error('no vault');
  const session = (await tryOpen(MAIN, passphrase)) ?? (await tryOpen(DECOY, passphrase));
  if (!session) throw new WrongPassphraseError();
  return session;
}

export async function hasSafetyPassphrase(): Promise<boolean> {
  return (await getPref<VaultMeta>(DECOY)) !== undefined;
}

/** Sets (or replaces) the safety passphrase. It must differ from the real one. */
export async function setSafetyPassphrase(passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<void> {
  if (await tryOpen(MAIN, passphrase)) throw new SamePassphraseError();
  // Replacing it starts a fresh decoy space.
  await clearSpace(DECOY);
  const { meta } = await makeMeta(passphrase, iterations);
  await setPref(DECOY, meta);
}

export async function removeSafetyPassphrase(): Promise<void> {
  await clearSpace(DECOY);
  await (await db()).delete('prefs', DECOY);
}

/** Deletes the rows that belong to one space (the ones its key can open). */
async function clearSpace(name: string, keyIn?: CryptoKey): Promise<void> {
  let key = keyIn;
  if (!key) {
    const meta = await getPref<VaultMeta>(name);
    if (!meta) return;
    // Without the passphrase we cannot tell rows apart, so we use the stored owner tag.
    const d = await db();
    for (const row of await d.getAll('seeds')) if (row.space === name) await d.delete('seeds', row.id);
    return;
  }
  const d = await db();
  for (const row of await d.getAll('seeds')) {
    try {
      await decryptJson(key, row.box);
      await d.delete('seeds', row.id);
    } catch {
      // belongs to the other space
    }
  }
}

export async function listItems(s: VaultSession): Promise<EvidenceItem[]> {
  const rows = await (await db()).getAll('seeds');
  const items: EvidenceItem[] = [];
  for (const r of rows) {
    try {
      items.push(await decryptJson<EvidenceItem>(s.key, r.box));
    } catch {
      // a row of the other space: invisible here
    }
  }
  return items.sort((a, b) => a.seal.record.index - b.seal.record.index);
}

export async function saveItem(s: VaultSession, item: EvidenceItem): Promise<void> {
  await (await db()).put('seeds', { id: item.id, box: await encryptJson(s.key, item), space: s.decoy ? DECOY : MAIN });
}

export async function deleteItem(id: string): Promise<void> {
  await (await db()).delete('seeds', id);
}

/**
 * "Delete everything". From the real vault it erases all evidence, the passphrases and the
 * code word. From the safety space it only empties that space, so nothing gives it away.
 */
export async function wipeVault(s?: VaultSession): Promise<void> {
  if (s?.decoy) return clearSpace(DECOY, s.key);
  const d = await db();
  await d.clear('seeds');
  for (const k of await d.getAllKeys('prefs')) if (typeof k === 'string' && !NOT_BACKED_UP.has(k)) await d.delete('prefs', k);
}

// ---- Encrypted backup -------------------------------------------------------------
// A backup holds the vault exactly as stored: everything stays encrypted with her
// passphrase, so the file is safe to keep in cloud storage or send to a trusted person.

export const BACKUP_FORMAT = 'sprout-garden-backup';
const NOT_BACKED_UP = new Set(['seeded']);

export interface Backup {
  format: typeof BACKUP_FORMAT;
  v: 1;
  exportedAt: string;
  prefs: Record<string, unknown>;
  seeds: Array<{ id: string; box: Sealed; space?: string }>;
}

export async function exportBackup(): Promise<Backup> {
  const d = await db();
  const prefs: Record<string, unknown> = {};
  // Every vault setting (all encrypted or hashed), but not the plant app's own state.
  for (const k of await d.getAllKeys('prefs')) {
    if (typeof k === 'string' && !NOT_BACKED_UP.has(k)) prefs[k] = await d.get('prefs', k);
  }
  return { format: BACKUP_FORMAT, v: 1, exportedAt: new Date().toISOString(), prefs, seeds: await d.getAll('seeds') };
}

function isSealed(x: unknown): x is Sealed {
  return typeof x === 'object' && x !== null && typeof (x as Sealed).iv === 'string' && typeof (x as Sealed).data === 'string';
}

export class BadBackupError extends Error {}

/** Restores a backup onto a device that has no vault yet. */
export async function importBackup(raw: unknown): Promise<number> {
  const b = raw as Backup;
  if (!b || b.format !== BACKUP_FORMAT || b.v !== 1 || !b.prefs?.[MAIN] || !Array.isArray(b.seeds)) throw new BadBackupError();
  if (!b.seeds.every((r) => typeof r.id === 'string' && isSealed(r.box))) throw new BadBackupError();
  if (await vaultExists()) throw new Error('a vault already exists on this device');
  const d = await db();
  for (const [k, v] of Object.entries(b.prefs)) if (!NOT_BACKED_UP.has(k) && /^[a-z]+2?$/.test(k)) await d.put('prefs', v, k);
  for (const row of b.seeds) await d.put('seeds', row);
  return b.seeds.length;
}
