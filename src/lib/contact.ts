// The trusted person: stored encrypted inside the vault (each space has its own).
import { readSetting, writeSetting, type VaultSession } from './vault';

export interface TrustedContact {
  name: string;
  phone: string;
}

const NAME = 'leaf';

export function getContact(s: VaultSession): Promise<TrustedContact | undefined> {
  return readSetting<TrustedContact>(s, NAME);
}

export function setContact(s: VaultSession, c: TrustedContact): Promise<void> {
  return writeSetting(s, NAME, { name: c.name.trim(), phone: c.phone.trim() });
}

export function clearContact(s: VaultSession): Promise<void> {
  return writeSetting(s, NAME, undefined);
}

/** Digits and a leading + only, for tel:, sms: and wa.me links. */
export function dialable(phone: string): string {
  const t = phone.trim();
  return (t.startsWith('+') ? '+' : '') + t.replace(/\D/g, '');
}

/** At least 5 digits, so an SOS message has somewhere to go. */
export const hasEnoughDigits = (phone: string): boolean => phone.replace(/\D/g, '').length >= 5;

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
