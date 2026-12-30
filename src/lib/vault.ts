// The app's storage in IndexedDB. The database and its stores have plant-app names, so
// someone looking at browser storage sees a garden, not evidence. Everything she saves is
// inside the container (container.ts), which always has the same size and looks random.
import { openDB, type IDBPDatabase } from 'idb';
import {
  createContainerStore, createSpaces, deleteEntry, ensureRegions, eraseSpace, exportRegions, getSetting, importRegions,
  openSpace, putEntries, setSetting, listEntries, REGIONS_BYTES, RegionFullError, STORE,
  type ContainerDb, type ContainerSchema, type Space,
} from './container';
import { PBKDF2_ITERATIONS, randomBytes, sha256Hex } from './crypto';
import { fromB64, fromHex, toB64, toHex, utf8 } from './encoding';
import type { EvidenceItem } from './types';

export { RegionFullError, SamePassphraseError, WrongPassphraseError } from './container';

export interface Plant {
  id: string;
  name: string;
  icon: string;
  everyDays: number;
  lastWatered: string;
  createdAt: string;
}

interface CodeWord {
  salt: string;
  hash: string;
}

interface SproutDB extends ContainerSchema {
  plants: { key: string; value: Plant };
  prefs: { key: string; value: unknown };
}

const DB_NAME = 'sprout-garden';
let dbPromise: Promise<IDBPDatabase<SproutDB>> | undefined;

export function db(): Promise<IDBPDatabase<SproutDB>> {
  dbPromise ??= openDB<SproutDB>(DB_NAME, 2, {
    async upgrade(d, oldVersion, _new, tx) {
      createContainerStore(d as unknown as ContainerDb);
      if (oldVersion < 1) {
        d.createObjectStore('plants', { keyPath: 'id' });
        d.createObjectStore('prefs');
        return;
      }
      // Version 1 showed whether a second space existed, so its vaults are deleted.
      (d as unknown as IDBPDatabase).deleteObjectStore('seeds');
      const prefs = tx.objectStore('prefs');
      for (const k of await prefs.getAllKeys()) if (k !== 'seeded' && k !== 'tag') await prefs.delete(k);
    },
  });
  return dbPromise;
}

const container = async () => (await db()) as unknown as ContainerDb;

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

async function hashWord(word: string): Promise<CodeWord> {
  const salt = toB64(randomBytes(16));
  return { salt, hash: await sha256Hex(salt + normaliseWord(word)) };
}

export async function isCodeWord(word: string): Promise<boolean> {
  const stored = await getPref<CodeWord>('tag');
  if (!stored) return normaliseWord(word) === DEFAULT_CODE_WORD;
  return (await sha256Hex(stored.salt + normaliseWord(word))) === stored.hash;
}

export async function setCodeWord(word: string): Promise<void> {
  await setPref('tag', await hashWord(word));
}

// ---- First launch -----------------------------------------------------------------

let preparing: Promise<void> | undefined;

/**
 * Creates everything the app will ever store, before she types a code word: both regions
 * and the default code word. After this, nothing in storage shows whether it is used.
 */
export function prepareStorage(): Promise<void> {
  preparing ??= (async () => {
    await ensureRegions(await container());
    const word = await hashWord(DEFAULT_CODE_WORD);
    // Checked and written in one transaction, so it can never replace a word she just chose.
    const tx = (await db()).transaction('prefs', 'readwrite');
    if ((await tx.store.get('tag')) === undefined) await tx.store.put(word, 'tag');
    await tx.done;
  })().catch((e: unknown) => {
    preparing = undefined;
    throw e;
  });
  return preparing;
}

/** True only before the first launch of Sprout, when nothing can have been saved yet. */
export async function isUntouched(): Promise<boolean> {
  return (await (await db()).count(STORE)) === 0;
}

// ---- Spaces -----------------------------------------------------------------------
// The app cannot tell whether a space exists, or whether there is another one.

export type VaultSession = Space;

/** The setting that says the welcome guide was closed in this space. */
export const GUIDE_SEEN = 'guided';

export interface NewVault {
  /** Opens a second, separate space. It can only be set here. */
  safety?: string;
  codeWord?: string;
  iterations?: number;
}

/** ERASES everything that was saved before, in both spaces, and starts again. */
export async function createVault(passphrase: string, { safety, codeWord, iterations }: NewVault = {}): Promise<VaultSession> {
  const [session, other] = await createSpaces(await container(), passphrase, safety, iterations);
  // Otherwise the welcome guide would greet whoever forces her to open it, and show that
  // the space was never used before.
  if (other) await writeSetting(other, GUIDE_SEEN, true);
  await setCodeWord(codeWord?.trim() || DEFAULT_CODE_WORD);
  return session!;
}

export async function unlockVault(passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<VaultSession> {
  await prepareStorage();
  return openSpace(await container(), passphrase, iterations);
}

/**
 * "Delete everything": refills the open space with random bytes, so it looks unused.
 * The code word stays, because it is shared, and it is always stored anyway.
 */
export async function wipeVault(s: VaultSession): Promise<void> {
  await eraseSpace(await container(), s);
}

// ---- Saving ------------------------------------------------------------------------

export type SaveProblem = 'full' | 'failed';
let reportSave: (problem: SaveProblem | null) => void = () => {};

/** The app shows a warning when any save fails, so evidence is never lost silently. */
export function onSaveResult(report: (problem: SaveProblem | null) => void): () => void {
  reportSave = report;
  return () => {
    reportSave = () => {};
  };
}

async function saving(job: (d: ContainerDb) => Promise<void>): Promise<void> {
  try {
    await job(await container());
  } catch (e) {
    reportSave(e instanceof RegionFullError ? 'full' : 'failed');
    throw e;
  }
  reportSave(null);
}

// An item is stored as the length of its JSON (4 bytes), the JSON, then the bytes of its
// images. In the JSON, `dataB64` holds only their length, because base64 needs 33% more room.

function encodeItem(item: EvidenceItem): Uint8Array<ArrayBuffer> {
  const files: Uint8Array[] = [];
  const strip = (f: { dataB64: string } | undefined) => {
    if (!f) return undefined;
    const bytes = fromB64(f.dataB64);
    files.push(bytes);
    return { ...f, dataB64: bytes.length };
  };
  const json = utf8(JSON.stringify({ ...item, file: strip(item.file), redacted: strip(item.redacted) }));
  const out = new Uint8Array(4 + json.length + files.reduce((sum, f) => sum + f.length, 0));
  new DataView(out.buffer).setUint32(0, json.length);
  out.set(json, 4);
  let at = 4 + json.length;
  for (const f of files) {
    out.set(f, at);
    at += f.length;
  }
  return out;
}

function decodeItem(data: Uint8Array<ArrayBuffer>): EvidenceItem {
  let at = 4 + new DataView(data.buffer, data.byteOffset).getUint32(0);
  const item = JSON.parse(new TextDecoder().decode(data.subarray(4, at))) as EvidenceItem;
  for (const f of [item.file, item.redacted]) {
    if (!f) continue;
    const length = f.dataB64 as unknown as number;
    f.dataB64 = toB64(data.subarray(at, at + length));
    at += length;
  }
  return item;
}

export async function listItems(s: VaultSession): Promise<EvidenceItem[]> {
  const items = (await listEntries(await container(), s)).map((e) => decodeItem(e.data));
  return items.sort((a, b) => a.seal.record.index - b.seal.record.index);
}

/** Saves all items or none. Much faster than saving them one by one. */
export function saveItems(s: VaultSession, items: EvidenceItem[]): Promise<void> {
  return saving((d) => putEntries(d, s, items.map((item) => ({ id: item.id, data: encodeItem(item) }))));
}

export function saveItem(s: VaultSession, item: EvidenceItem): Promise<void> {
  return saveItems(s, [item]);
}

export function deleteItem(s: VaultSession, id: string): Promise<void> {
  return saving((d) => deleteEntry(d, s, id));
}

/** Small settings of one space, such as linked accounts or check-ins. */
export async function readSetting<T>(s: VaultSession, name: string): Promise<T | undefined> {
  return getSetting<T>(await container(), s, name);
}

export function writeSetting(s: VaultSession, name: string, value: unknown): Promise<void> {
  return saving((d) => setSetting(d, s, name, value));
}

// ---- Encrypted backup --------------------------------------------------------------
// The whole container and the code word, exactly as stored. It always has the same size,
// and like the storage it does not show how many spaces are used.

const BACKUP_MAGIC = utf8('sprout-garden-backup\x02');
const SALT_BYTES = 16;
const HASH_BYTES = 32;
export const BACKUP_BYTES = BACKUP_MAGIC.length + SALT_BYTES + HASH_BYTES + REGIONS_BYTES;

export class BadBackupError extends Error {}

export async function exportBackup(): Promise<Uint8Array<ArrayBuffer>> {
  await prepareStorage();
  const word = (await getPref<CodeWord>('tag'))!;
  const out = new Uint8Array(BACKUP_BYTES);
  let at = 0;
  for (const part of [BACKUP_MAGIC, fromB64(word.salt), fromHex(word.hash), await exportRegions(await container())]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Restores a backup. This ERASES everything on this device first, in both spaces. */
export async function importBackup(file: Uint8Array<ArrayBuffer>): Promise<void> {
  if (file.length !== BACKUP_BYTES || !BACKUP_MAGIC.every((b, i) => file[i] === b)) throw new BadBackupError();
  const salt = BACKUP_MAGIC.length;
  const hash = salt + SALT_BYTES;
  const regions = hash + HASH_BYTES;
  await importRegions(await container(), file.subarray(regions));
  await setPref('tag', { salt: toB64(file.subarray(salt, hash)), hash: toHex(file.subarray(hash, regions)) });
}
