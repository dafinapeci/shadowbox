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
  seeds: { key: string; value: { id: string; box: Sealed } };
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

export interface VaultSession {
  key: CryptoKey;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
}

const CHECK_TEXT = 'sprout-ok';

export async function vaultExists(): Promise<boolean> {
  return (await getPref<VaultMeta>('soil')) !== undefined;
}

export async function createVault(passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<VaultSession> {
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
  await setPref('soil', meta);
  return { key, privateJwk, publicJwk };
}

export class WrongPassphraseError extends Error {}

export async function unlockVault(passphrase: string): Promise<VaultSession> {
  const meta = await getPref<VaultMeta>('soil');
  if (!meta) throw new Error('no vault');
  const key = await deriveKey(passphrase, fromB64(meta.salt), meta.iterations);
  try {
    if ((await decryptJson<string>(key, meta.check)) !== CHECK_TEXT) throw new Error();
  } catch {
    throw new WrongPassphraseError();
  }
  const keys = await decryptJson<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey }>(key, meta.keys);
  return { key, ...keys };
}

export async function listItems(s: VaultSession): Promise<EvidenceItem[]> {
  const rows = await (await db()).getAll('seeds');
  const items = await Promise.all(rows.map((r) => decryptJson<EvidenceItem>(s.key, r.box)));
  return items.sort((a, b) => a.seal.record.index - b.seal.record.index);
}

export async function saveItem(s: VaultSession, item: EvidenceItem): Promise<void> {
  await (await db()).put('seeds', { id: item.id, box: await encryptJson(s.key, item) });
}

export async function deleteItem(id: string): Promise<void> {
  await (await db()).delete('seeds', id);
}

/** Erases the vault and its evidence. The plants (the disguise) stay. */
export async function wipeVault(): Promise<void> {
  const d = await db();
  await d.clear('seeds');
  await d.delete('prefs', 'soil');
  await d.delete('prefs', 'tag');
}
