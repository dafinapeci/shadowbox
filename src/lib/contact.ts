// The trusted person: stored encrypted inside the vault (each space has its own).
import { decryptJson, encryptJson, type Sealed } from './crypto';
import { getPref, setPref, db, type VaultSession } from './vault';

export interface TrustedContact {
  name: string;
  phone: string;
}

const prefKey = (s: VaultSession) => (s.decoy ? 'leaf2' : 'leaf');

export async function getContact(s: VaultSession): Promise<TrustedContact | undefined> {
  const box = await getPref<Sealed>(prefKey(s));
  if (!box) return undefined;
  try {
    return await decryptJson<TrustedContact>(s.key, box);
  } catch {
    return undefined;
  }
}

export async function setContact(s: VaultSession, c: TrustedContact): Promise<void> {
  await setPref(prefKey(s), await encryptJson(s.key, { name: c.name.trim(), phone: c.phone.trim() }));
}

export async function clearContact(s: VaultSession): Promise<void> {
  await (await db()).delete('prefs', prefKey(s));
}

/** Digits and a leading + only, for tel:, sms: and wa.me links. */
export function dialable(phone: string): string {
  const t = phone.trim();
  return (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, '');
}

export function sosMessage(base: string, location?: { lat: number; lng: number }): string {
  return location ? `${base} https://maps.google.com/?q=${location.lat.toFixed(5)},${location.lng.toFixed(5)}` : base;
}

/** sms: link. iOS and Android both accept ?body= when the number is in the path. */
export function smsLink(phone: string, body: string): string {
  return `sms:${dialable(phone)}?body=${encodeURIComponent(body)}`;
}

export function whatsappLink(phone: string, body: string): string {
  return `https://wa.me/${dialable(phone).replace('+', '')}?text=${encodeURIComponent(body)}`;
}

export function currentLocation(timeoutMs = 8000): Promise<{ lat: number; lng: number } | undefined> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}
