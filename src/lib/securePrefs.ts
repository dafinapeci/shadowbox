// Small encrypted settings that belong to one space (real or safety), e.g. aliases or check-ins.
import { decryptJson, encryptJson, type Sealed } from './crypto';
import { getPref, setPref, type VaultSession } from './vault';

const keyFor = (s: VaultSession, name: string) => (s.decoy ? `${name}2` : name);

export async function getSecure<T>(s: VaultSession, name: string, fallback: T): Promise<T> {
  const box = await getPref<Sealed>(keyFor(s, name));
  if (!box) return fallback;
  try {
    return await decryptJson<T>(s.key, box);
  } catch {
    return fallback;
  }
}

export async function setSecure(s: VaultSession, name: string, value: unknown): Promise<void> {
  await setPref(keyFor(s, name), await encryptJson(s.key, value));
}
