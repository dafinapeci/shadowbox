// Two regions of the same fixed size that always exist and always look like random bytes.
// A space is a region whose header opens with a passphrase. An unused region is only
// random bytes, and encrypted data looks the same, so nobody can tell which one is used.
// Nothing here knows which space matters more. See docs/deniability.md.
import type { DBSchema, IDBPDatabase, IDBPTransaction } from 'idb';
import { PBKDF2_ITERATIONS, deriveKey, generateSigningKey, randomBytes } from './crypto';
import { utf8 } from './encoding';

type Bytes = Uint8Array<ArrayBuffer>;

export const STORE = 'beds';
export interface ContainerSchema extends DBSchema {
  [STORE]: { key: string; value: Bytes };
}
export type ContainerDb = IDBPDatabase<ContainerSchema>;

export const REGIONS = ['a', 'b'] as const;
export type Region = (typeof REGIONS)[number];

/** Never grows: a growing region would show that something is being stored. */
export const REGION_BYTES = 24 * 1024 * 1024;
/** Also the most that crypto.getRandomValues accepts in one call. */
export const CHUNK_BYTES = 65_536;
export const CHUNKS = REGION_BYTES / CHUNK_BYTES;

const IV_BYTES = 12;
const TAG_BYTES = 16;
const SALT_BYTES = 16;
const KEY_BYTES = 32;
/** What one chunk can hold. */
export const CHUNK_DATA = CHUNK_BYTES - IV_BYTES - TAG_BYTES;
const HEADER_DATA = 1024;
export const HEADER_BYTES = SALT_BYTES + IV_BYTES + HEADER_DATA + TAG_BYTES;

/** The index always starts in this chunk. */
const ROOT = 0;
/** How many chunks one transaction fills, to keep memory low on phones. */
const FILL_BATCH = 16;

export const headerKey = (r: Region) => `${r}/head`;
export const chunkKey = (r: Region, n: number) => `${r}/${String(n).padStart(3, '0')}`;

export class WrongPassphraseError extends Error {}
export class SamePassphraseError extends Error {}
/** The space has no room left. Nothing was changed. */
export class RegionFullError extends Error {}

/** An open space. The keys live in memory only. */
export interface Space {
  region: Region;
  key: CryptoKey;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
}

// ---- Encryption ---------------------------------------------------------------------

async function seal(key: CryptoKey, place: string, plain: Bytes): Promise<Bytes> {
  const iv = randomBytes(IV_BYTES);
  // The place is authenticated too, so records cannot be swapped.
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(place) }, key, plain);
  const out = new Uint8Array(IV_BYTES + ct.byteLength);
  out.set(iv);
  out.set(new Uint8Array(ct), IV_BYTES);
  return out;
}

async function unseal(key: CryptoKey, place: string, box: Bytes): Promise<Bytes> {
  const iv = box.subarray(0, IV_BYTES);
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8(place) }, key, box.subarray(IV_BYTES)),
  );
}

// ---- Creating the regions -----------------------------------------------------------

export function createContainerStore(d: ContainerDb): void {
  d.createObjectStore(STORE);
}

const regionKeys = (r: Region) => [headerKey(r), ...Array.from({ length: CHUNKS }, (_, n) => chunkKey(r, n))];
const randomRecord = (key: string) => randomBytes(key.endsWith('/head') ? HEADER_BYTES : CHUNK_BYTES);

const startWrite = (d: ContainerDb) => d.transaction(STORE, 'readwrite', { durability: 'strict' });

/** Writes all records or none. A write that fails must not let the earlier ones through. */
async function commit(tx: IDBPTransaction<ContainerSchema, [typeof STORE], 'readwrite'>, records: Array<[string, Bytes]>): Promise<void> {
  try {
    await Promise.all([...records.map(async ([key, value]) => tx.store.put(value, key)), tx.done]);
  } catch (e) {
    try {
      tx.abort();
    } catch {
      // already aborted
    }
    throw e;
  }
}

async function fillRandom(d: ContainerDb, keys: string[], onlyMissing: boolean): Promise<void> {
  for (let i = 0; i < keys.length; i += FILL_BATCH) {
    const tx = d.transaction(STORE, 'readwrite');
    await Promise.all([
      ...keys.slice(i, i + FILL_BATCH).map(async (key) => {
        if (onlyMissing && (await tx.store.getKey(key)) !== undefined) return;
        await tx.store.put(randomRecord(key), key);
      }),
      tx.done,
    ]);
  }
}

/** Creates both regions, or finishes creating them. Never touches a record that exists. */
export async function ensureRegions(d: ContainerDb): Promise<void> {
  const present = new Set(await d.getAllKeys(STORE));
  await fillRandom(d, REGIONS.flatMap(regionKeys).filter((k) => !present.has(k)), true);
}

// ---- Headers ------------------------------------------------------------------------

async function newSpace(region: Region, passphrase: string, iterations: number): Promise<{ space: Space; header: Bytes }> {
  const raw = randomBytes(KEY_BYTES);
  const keys = await generateSigningKey();
  const json = utf8(JSON.stringify(keys));
  if (KEY_BYTES + 2 + json.length > HEADER_DATA) throw new Error('signing keys do not fit in the header');
  const plain = new Uint8Array(HEADER_DATA);
  plain.set(raw);
  new DataView(plain.buffer).setUint16(KEY_BYTES, json.length);
  plain.set(json, KEY_BYTES + 2);

  const salt = randomBytes(SALT_BYTES);
  const box = await seal(await deriveKey(passphrase, salt, iterations), headerKey(region), plain);
  const header = new Uint8Array(HEADER_BYTES);
  header.set(salt);
  header.set(box, SALT_BYTES);
  return { space: { region, key: await importDataKey(raw), ...keys }, header };
}

const importDataKey = (raw: Bytes) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function tryHeader(region: Region, header: Bytes, passphrase: string, iterations: number): Promise<Space | undefined> {
  const key = await deriveKey(passphrase, header.slice(0, SALT_BYTES), iterations);
  let plain: Bytes;
  try {
    plain = await unseal(key, headerKey(region), header.subarray(SALT_BYTES));
  } catch {
    return undefined;
  }
  const length = new DataView(plain.buffer).getUint16(KEY_BYTES);
  const json = new TextDecoder().decode(plain.subarray(KEY_BYTES + 2, KEY_BYTES + 2 + length));
  const keys = JSON.parse(json) as Pick<Space, 'privateJwk' | 'publicJwk'>;
  return { region, key: await importDataKey(plain.slice(0, KEY_BYTES)), ...keys };
}

/** Always tries both headers, even when the first one opens, so the work never differs. */
export async function openSpace(d: ContainerDb, passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<Space> {
  await ensureRegions(d);
  const found = await Promise.all(
    REGIONS.map(async (r) => tryHeader(r, (await d.get(STORE, headerKey(r)))!, passphrase, iterations)),
  );
  const space = found.find((s) => s !== undefined);
  if (!space) throw new WrongPassphraseError();
  return space;
}

/**
 * Erases BOTH regions and sets up one or two spaces. The region of the first passphrase is
 * picked at random and the choice is not stored. Returns them in the order given.
 */
export function createSpaces(d: ContainerDb, main: string, safety?: string, iterations = PBKDF2_ITERATIONS): Promise<Space[]> {
  return exclusive(async () => {
    if (safety !== undefined && safety.normalize('NFKC') === main.normalize('NFKC')) throw new SamePassphraseError();
    const order: Region[] = randomBytes(1)[0]! & 1 ? ['b', 'a'] : ['a', 'b'];
    const first = await newSpace(order[0]!, main, iterations);
    const spaces = safety === undefined ? [first] : [first, await newSpace(order[1]!, safety, iterations)];

    // The old keys go first. If this is interrupted, nothing half-erased can be opened.
    await forgetKeys(d, REGIONS);
    await fillRandom(d, REGIONS.flatMap(regionKeys), false);

    const records: Array<[string, Bytes]> = [];
    for (const { space, header } of spaces) {
      const [root] = packIndex({ items: new Map(), settings: new Map() }, []);
      records.push([headerKey(space.region), header]);
      records.push([chunkKey(space.region, ROOT), await seal(space.key, chunkKey(space.region, ROOT), root!)]);
    }
    await commit(startWrite(d), records);
    return spaces.map((s) => s.space);
  });
}

/** Refills one space and its header with random bytes. The other region is not touched. */
export function eraseSpace(d: ContainerDb, s: Space): Promise<void> {
  return exclusive(async () => {
    await forgetKeys(d, [s.region]);
    await fillRandom(d, regionKeys(s.region), false);
  });
}

/** Replacing the index too makes a save from another open tab fail instead of vanishing. */
async function forgetKeys(d: ContainerDb, regions: readonly Region[]): Promise<void> {
  const keys = regions.flatMap((r) => [headerKey(r), chunkKey(r, ROOT)]);
  await commit(startWrite(d), keys.map((k) => [k, randomRecord(k)]));
}

// ---- Index --------------------------------------------------------------------------
// Lists which part of which chunk belongs to which item, plus the small settings.
// It starts in chunk 0: length of the JSON (4 bytes), number of extra chunks (2), their
// numbers (2 each), then the JSON, which continues in the extra chunks.

/** Chunk, offset and length. Small items share a chunk, large ones are split over several. */
type Piece = [chunk: number, offset: number, length: number];

interface Index {
  items: Map<string, Piece[]>;
  settings: Map<string, unknown>;
}

const indexJson = (index: Index) => utf8(JSON.stringify([[...index.items], [...index.settings]]));

function extraChunksFor(jsonLength: number): number {
  let k = 0;
  while (jsonLength > CHUNK_DATA * (k + 1) - 6 - 2 * k) k++;
  return k;
}

/** The content of chunk 0, followed by that of each extra chunk. */
function packIndex(index: Index, extra: number[]): Bytes[] {
  const json = indexJson(index);
  const all = new Uint8Array(CHUNK_DATA * (extra.length + 1));
  const view = new DataView(all.buffer);
  view.setUint32(0, json.length);
  view.setUint16(4, extra.length);
  extra.forEach((n, i) => view.setUint16(6 + 2 * i, n));
  all.set(json, 6 + 2 * extra.length);
  return Array.from({ length: extra.length + 1 }, (_, i) => all.slice(i * CHUNK_DATA, (i + 1) * CHUNK_DATA));
}

async function readChunks(d: ContainerDb, s: Space, numbers: number[]): Promise<Map<number, Bytes>> {
  const tx = d.transaction(STORE);
  const boxes = await Promise.all(numbers.map((n) => tx.store.get(chunkKey(s.region, n))));
  return new Map(
    await Promise.all(numbers.map(async (n, i) => [n, await unseal(s.key, chunkKey(s.region, n), boxes[i]!)] as const)),
  );
}

async function readIndex(d: ContainerDb, s: Space, rootBox: Bytes): Promise<{ index: Index; extra: number[] }> {
  const root = await unseal(s.key, chunkKey(s.region, ROOT), rootBox);
  const view = new DataView(root.buffer);
  const length = view.getUint32(0);
  const extra = Array.from({ length: view.getUint16(4) }, (_, i) => view.getUint16(6 + 2 * i));
  const rest = await readChunks(d, s, extra);
  const all = new Uint8Array(CHUNK_DATA * (extra.length + 1));
  all.set(root);
  extra.forEach((n, i) => all.set(rest.get(n)!, (i + 1) * CHUNK_DATA));
  const start = 6 + 2 * extra.length;
  const [items, settings] = JSON.parse(new TextDecoder().decode(all.subarray(start, start + length))) as [
    Array<[string, Piece[]]>, Array<[string, unknown]>,
  ];
  return { index: { items: new Map(items), settings: new Map(settings) }, extra };
}

// ---- Staying correct when two things happen at once ---------------------------------

let queue: Promise<unknown> = Promise.resolve();

/** Changes run one after the other. */
function exclusive<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job);
  queue = run.catch(() => {});
  return run;
}

const MAX_TRIES = 50;
const CHANGED = Symbol('changed');

/** Every write encrypts the index with a new random IV, so the IV shows if it changed. */
const sameVersion = (x: Bytes | undefined, y: Bytes) => x !== undefined && y.subarray(0, IV_BYTES).every((b, i) => b === x[i]);

/**
 * Runs `job` on a consistent state. The queue above does not cover other tabs, so if the
 * index changed in the meantime, the job starts again from the new state.
 */
async function consistent<T>(
  d: ContainerDb, s: Space, job: (state: { index: Index; extra: number[] }, rootBox: Bytes) => Promise<T | typeof CHANGED>,
): Promise<T> {
  const rootKey = chunkKey(s.region, ROOT);
  for (let i = 0; i < MAX_TRIES; i++) {
    const rootBox = (await d.get(STORE, rootKey))!;
    try {
      const result = await job(await readIndex(d, s, rootBox), rootBox);
      if (result !== CHANGED) return result;
    } catch (e) {
      if (sameVersion(await d.get(STORE, rootKey), rootBox)) throw e;
    }
  }
  throw new Error('the space is being changed somewhere else');
}

// ---- Reading ------------------------------------------------------------------------

export interface Entry {
  id: string;
  data: Bytes;
}

export function listEntries(d: ContainerDb, s: Space): Promise<Entry[]> {
  return consistent(d, s, async ({ index }, rootBox) => {
    const chunks = await readChunks(d, s, [...new Set([...index.items.values()].flat().map((p) => p[0]))]);
    // The chunks were read after the index, so make sure they still belong together.
    if (!sameVersion(await d.get(STORE, chunkKey(s.region, ROOT)), rootBox)) return CHANGED;
    return [...index.items].map(([id, pieces]) => {
      const data = new Uint8Array(pieces.reduce((sum, p) => sum + p[2], 0));
      let at = 0;
      for (const [chunk, offset, length] of pieces) {
        data.set(chunks.get(chunk)!.subarray(offset, offset + length), at);
        at += length;
      }
      return { id, data };
    });
  });
}

export function getSetting<T>(d: ContainerDb, s: Space, name: string): Promise<T | undefined> {
  return consistent(d, s, async ({ index }) => index.settings.get(name) as T | undefined);
}

// ---- Writing ------------------------------------------------------------------------

/** Adds or replaces entries, all of them or none. The index is written once. */
export function putEntries(d: ContainerDb, s: Space, entries: Entry[]): Promise<void> {
  // If an id is given twice, the last one wins.
  const unique = [...new Map(entries.map((e) => [e.id, e])).values()];
  return change(d, s, { remove: unique.map((e) => e.id), add: unique });
}

export function deleteEntry(d: ContainerDb, s: Space, id: string): Promise<void> {
  return change(d, s, { remove: [id] });
}

/** Small settings live in the index itself. `undefined` removes one. */
export function setSetting(d: ContainerDb, s: Space, name: string, value: unknown): Promise<void> {
  return change(d, s, { setting: [name, value] });
}

interface Change {
  remove?: string[];
  add?: Entry[];
  setting?: [name: string, value: unknown];
}

/** A piece while a change is being planned. `data` is set when it is new. */
interface Placed {
  piece: Piece;
  data?: Bytes;
}

function change(d: ContainerDb, s: Space, { remove = [], add = [], setting }: Change): Promise<void> {
  return exclusive(() =>
    consistent<void>(d, s, async ({ index, extra: oldExtra }, rootBox) => {
      // What each chunk holds now.
      const used = new Map<number, Placed[]>();
      for (const piece of [...index.items.values()].flat()) {
        used.set(piece[0], [...(used.get(piece[0]) ?? []), { piece }]);
      }
      const dirty = new Set<number>();

      for (const id of remove) {
        for (const piece of index.items.get(id) ?? []) {
          used.set(piece[0], used.get(piece[0])!.filter((p) => p.piece !== piece));
          dirty.add(piece[0]);
        }
        index.items.delete(id);
      }

      const free: number[] = [];
      for (let n = ROOT + 1; n < CHUNKS; n++) if (!used.get(n)?.length && !oldExtra.includes(n)) free.push(n);
      const takeFree = () => {
        const n = free.shift();
        if (n === undefined) throw new RegionFullError();
        return n;
      };

      const room = new Map<number, number>();
      for (const [n, list] of used) if (list.length) room.set(n, CHUNK_DATA - list.reduce((sum, p) => sum + p.piece[2], 0));
      for (const { id, data } of add) {
        const pieces: Piece[] = [];
        for (let at = 0; at === 0 || at < data.length; at += CHUNK_DATA) {
          const part = data.subarray(at, at + CHUNK_DATA);
          let chunk = [...room].find(([, left]) => left >= part.length)?.[0];
          if (chunk === undefined) {
            chunk = takeFree();
            room.set(chunk, CHUNK_DATA);
            used.set(chunk, []);
          }
          const piece: Piece = [chunk, 0, part.length];
          pieces.push(piece);
          used.get(chunk)!.push({ piece, data: part });
          room.set(chunk, room.get(chunk)! - part.length);
          dirty.add(chunk);
        }
        index.items.set(id, pieces);
      }

      if (setting) {
        if (setting[1] === undefined) index.settings.delete(setting[0]);
        else index.settings.set(...setting);
      }

      // Rebuild the chunks that changed. One that became empty is refilled with random bytes.
      const writes = new Map<number, Bytes>();
      const refill = new Set<number>();
      const old = await readChunks(d, s, [...dirty].filter((n) => used.get(n)!.some((p) => !p.data)));
      for (const n of dirty) {
        const list = used.get(n)!;
        if (!list.length) {
          refill.add(n);
          continue;
        }
        const plain = new Uint8Array(CHUNK_DATA);
        let at = 0;
        for (const { piece, data } of list) {
          plain.set(data ?? old.get(n)!.subarray(piece[1], piece[1] + piece[2]), at);
          piece[1] = at;
          at += piece[2];
        }
        writes.set(n, plain);
      }

      // The index comes last, because only now every offset is known.
      const needed = extraChunksFor(indexJson(index).length);
      const extra = oldExtra.slice(0, needed);
      while (extra.length < needed) extra.push(takeFree());
      for (const n of oldExtra.slice(needed)) refill.add(n);
      packIndex(index, extra).forEach((plain, i) => writes.set(i === 0 ? ROOT : extra[i - 1]!, plain));

      const records: Array<[string, Bytes]> = [];
      for (const n of refill) if (!writes.has(n)) records.push([chunkKey(s.region, n), randomBytes(CHUNK_BYTES)]);
      for (const [n, plain] of writes) {
        const key = chunkKey(s.region, n);
        records.push([key, await seal(s.key, key, plain)]);
      }

      // One transaction, so an interrupted save leaves the old state as it was.
      const rootKey = chunkKey(s.region, ROOT);
      const tx = startWrite(d);
      if (!sameVersion(await tx.store.get(rootKey), rootBox)) {
        await tx.done;
        return CHANGED;
      }
      await commit(tx, records);
    }),
  );
}

// ---- Copying the whole container ------------------------------------------------------

export const REGIONS_BYTES = REGIONS.length * (HEADER_BYTES + REGION_BYTES);

/** Every record of both regions in a fixed order. The size is always the same. */
export async function exportRegions(d: ContainerDb): Promise<Bytes> {
  await ensureRegions(d);
  const tx = d.transaction(STORE);
  const out = new Uint8Array(REGIONS_BYTES);
  let at = 0;
  for (const key of REGIONS.flatMap(regionKeys)) {
    const record = (await tx.store.get(key))!;
    out.set(record, at);
    at += record.length;
  }
  return out;
}

/** Replaces both regions. The headers come last, so a half-finished copy never opens. */
export function importRegions(d: ContainerDb, data: Bytes): Promise<void> {
  if (data.length !== REGIONS_BYTES) throw new Error('wrong size');
  return exclusive(async () => {
    await forgetKeys(d, REGIONS);
    const heads: Array<[string, Bytes]> = [];
    const chunks: Array<[string, Bytes]> = [];
    let at = 0;
    for (const r of REGIONS) {
      for (const key of regionKeys(r)) {
        const size = key === headerKey(r) ? HEADER_BYTES : CHUNK_BYTES;
        // A copy, because storing a view would store the whole file with it.
        const record: [string, Bytes] = [key, data.slice(at, at + size)];
        (key === headerKey(r) || key === chunkKey(r, ROOT) ? heads : chunks).push(record);
        at += size;
      }
    }
    for (let i = 0; i < chunks.length; i += FILL_BATCH) await commit(startWrite(d), chunks.slice(i, i + FILL_BATCH));
    await commit(startWrite(d), heads);
  });
}
