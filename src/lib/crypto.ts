// WebCrypto wrappers: hashing, the vault's encryption key and its signing key.
import { canonicalJson } from './canonical';
import { fromB64, toB64, toHex, utf8 } from './encoding';

const subtle = () => globalThis.crypto.subtle;

export async function sha256(data: Uint8Array<ArrayBuffer> | ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await subtle().digest('SHA-256', data));
}

export async function sha256Hex(data: Uint8Array<ArrayBuffer> | ArrayBuffer | string): Promise<string> {
  return toHex(await sha256(typeof data === 'string' ? utf8(data) : data));
}

export async function hashCanonical(value: unknown): Promise<string> {
  return sha256Hex(canonicalJson(value));
}

export function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export function randomId(): string {
  return toHex(randomBytes(12));
}

// ---- Passphrase -> AES-GCM key -------------------------------------------------

export const PBKDF2_ITERATIONS = 600_000;

export async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', utf8(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export interface Sealed {
  iv: string;
  data: string;
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, utf8(JSON.stringify(value)));
  return { iv: toB64(iv), data: toB64(ct) };
}

export async function decryptJson<T>(key: CryptoKey, box: Sealed): Promise<T> {
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.data));
  return JSON.parse(new TextDecoder().decode(pt)) as T;
}

// ---- Signing key (ECDSA P-256) --------------------------------------------------

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const ECDSA_SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export async function generateSigningKey(): Promise<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey }> {
  const pair = await subtle().generateKey(ECDSA, true, ['sign', 'verify']);
  const privateJwk = await subtle().exportKey('jwk', pair.privateKey);
  const publicJwk = await subtle().exportKey('jwk', pair.publicKey);
  return { privateJwk, publicJwk: { kty: publicJwk.kty, crv: publicJwk.crv, x: publicJwk.x, y: publicJwk.y } };
}

export async function signBytes(privateJwk: JsonWebKey, data: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await subtle().importKey('jwk', privateJwk, ECDSA, false, ['sign']);
  return toB64(await subtle().sign(ECDSA_SIGN, key, data));
}

export async function verifyBytes(publicJwk: JsonWebKey, data: Uint8Array<ArrayBuffer>, signatureB64: string): Promise<boolean> {
  try {
    const key = await subtle().importKey(
      'jwk',
      { kty: publicJwk.kty, crv: publicJwk.crv, x: publicJwk.x, y: publicJwk.y },
      ECDSA,
      false,
      ['verify'],
    );
    return await subtle().verify(ECDSA_SIGN, key, fromB64(signatureB64), data);
  } catch {
    return false;
  }
}

/** RFC 7638 thumbprint of an EC public key, shortened for people to read. */
export async function keyFingerprint(publicJwk: JsonWebKey): Promise<string> {
  const full = await sha256Hex(`{"crv":"${publicJwk.crv}","kty":"${publicJwk.kty}","x":"${publicJwk.x}","y":"${publicJwk.y}"}`);
  return full.slice(0, 16).toUpperCase().match(/.{4}/g)!.join('-');
}
