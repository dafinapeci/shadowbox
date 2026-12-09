// App-wide vault state: the open session (key in memory only), the decrypted items,
// and the quick exit. Locking drops the key; nothing readable stays in memory.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { listItems, saveItem, type VaultSession } from '../lib/vault';
import { fetchTimestamp } from '../lib/seal';
import type { EvidenceItem } from '../lib/types';

export type Screen = 'disguise' | 'unlock' | 'vault';

interface VaultValue {
  session: VaultSession | null;
  items: EvidenceItem[];
  screen: Screen;
  setScreen: (s: Screen) => void;
  open: (s: VaultSession) => Promise<void>;
  lock: () => void;
  refresh: () => Promise<void>;
  upsert: (item: EvidenceItem) => Promise<void>;
  stampMissing: () => Promise<number>;
  aiAvailable: boolean | null;
}

const VaultContext = createContext<VaultValue | null>(null);

const AUTO_LOCK_MS = 5 * 60_000;

export function VaultProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<VaultSession | null>(null);
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [screen, setScreen] = useState<Screen>('disguise');
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const sessionRef = useRef<VaultSession | null>(null);
  sessionRef.current = session;

  const lock = useCallback(() => {
    setSession(null);
    setItems([]);
    setScreen('disguise');
    window.scrollTo(0, 0);
    // Keep the address bar neutral.
    if (location.pathname !== '/') history.replaceState(null, '', '/');
  }, []);

  const open = useCallback(async (s: VaultSession) => {
    setItems(await listItems(s));
    setSession(s);
    setScreen('vault');
  }, []);

  const stampRef = useRef<() => Promise<number>>(async () => 0);

  const refresh = useCallback(async () => {
    if (sessionRef.current) setItems(await listItems(sessionRef.current));
  }, []);

  const upsert = useCallback(async (item: EvidenceItem) => {
    const s = sessionRef.current;
    if (!s) return;
    await saveItem(s, item);
    setItems((prev) => {
      const rest = prev.filter((p) => p.id !== item.id);
      return [...rest, item].sort((a, b) => a.seal.record.index - b.seal.record.index);
    });
  }, []);

  const stampMissing = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return 0;
    const current = await listItems(s);
    // The newest item's timestamp also covers every earlier item in the chain,
    // so one request is enough however many items were saved offline or imported.
    const newest = current[current.length - 1];
    let added = 0;
    if (newest && !newest.seal.timestamp) {
      const ts = await fetchTimestamp(newest.seal.sealHash);
      if (ts) {
        await saveItem(s, { ...newest, seal: { ...newest.seal, timestamp: ts } });
        added = 1;
      }
    }
    setItems(await listItems(s));
    return added;
  }, []);

  stampRef.current = stampMissing;

  // Timestamps missed while offline are fetched as soon as possible, without her doing anything.
  useEffect(() => {
    if (!session) return;
    if (navigator.onLine && items.length && !items[items.length - 1]!.seal.timestamp) void stampRef.current();
    const onOnline = () => void stampRef.current();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
    // Only on open/close of the vault, not on every item change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Quick exit: Esc twice within a second.
  useEffect(() => {
    let last = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const now = Date.now();
      if (now - last < 1000) {
        lock();
        last = 0;
      } else last = now;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lock]);

  // Auto-lock when the tab has been hidden for a while.
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > AUTO_LOCK_MS && sessionRef.current) lock();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [lock]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : { ai: false }))
      .then((b: { ai?: boolean }) => setAiAvailable(Boolean(b.ai)))
      .catch(() => setAiAvailable(false));
  }, []);

  const value = useMemo<VaultValue>(
    () => ({ session, items, screen, setScreen, open, lock, refresh, upsert, stampMissing, aiAvailable }),
    [session, items, screen, open, lock, refresh, upsert, stampMissing, aiAvailable],
  );
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultValue {
  const v = useContext(VaultContext);
  if (!v) throw new Error('useVault outside VaultProvider');
  return v;
}
