// Password-protected share package: the evidence file, encrypted with a one-off share code.
// She sends the file one way (email, chat) and says the code another way (a call), so a
// leaked file on its own reveals nothing. The public verifier opens it with the code.
import { decryptJson, deriveKey, encryptJson, randomBytes } from './crypto';
import { fromB64, toB64 } from './encoding';
import type { Bundle } from './bundle';

export const SHARE_FORMAT = 'shadowbox-share';
const ITERATIONS = 250_000;
// No 0/O, 1/I/L: easy to read out over the phone.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export interface SharePackage {
  format: typeof SHARE_FORMAT;
  v: 1;
  createdAt: string;
  salt: string;
  iterations: number;
  iv: string;
  data: string;
}

/** 12 characters in 3 groups, about 59 bits: e.g. K7QP-3MXD-9TRA. */
export function generateShareCode(): string {
  const bytes = randomBytes(12);
  const chars = [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

const normaliseCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function createSharePackage(bundle: Bundle, code: string, iterations = ITERATIONS): Promise<SharePackage> {
  const salt = randomBytes(16);
  const key = await deriveKey(normaliseCode(code), salt, iterations);
  const box = await encryptJson(key, bundle);
  return { format: SHARE_FORMAT, v: 1, createdAt: new Date().toISOString(), salt: toB64(salt), iterations, iv: box.iv, data: box.data };
}

export function isSharePackage(x: unknown): x is SharePackage {
  const p = x as SharePackage;
  return !!p && p.format === SHARE_FORMAT && p.v === 1 && typeof p.salt === 'string' && typeof p.data === 'string';
}

export class WrongShareCodeError extends Error {}

export async function openSharePackage(pkg: SharePackage, code: string): Promise<unknown> {
  const key = await deriveKey(normaliseCode(code), fromB64(pkg.salt), pkg.iterations);
  try {
    return await decryptJson<unknown>(key, { iv: pkg.iv, data: pkg.data });
  } catch {
    throw new WrongShareCodeError();
  }
}
