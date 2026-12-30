// Small encrypted settings that belong to one space, e.g. aliases or check-ins.
import { readSetting, writeSetting, type VaultSession } from './vault';

export async function getSecure<T>(s: VaultSession, name: string, fallback: T): Promise<T> {
  return (await readSetting<T>(s, name)) ?? fallback;
}

export function setSecure(s: VaultSession, name: string, value: unknown): Promise<void> {
  return writeSetting(s, name, value);
}
