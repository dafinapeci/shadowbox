// Display preferences (text size, contrast, motion) and the person's country.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { countryByCode, type Country } from '../data/resources';

export type TextSize = 'normal' | 'large' | 'xlarge';
export type Theme = 'system' | 'light' | 'dark';

interface Prefs {
  textSize: TextSize;
  contrast: boolean;
  reduceMotion: boolean;
  theme: Theme;
  shakeToLeave: boolean;
  country: string;
}

interface PrefsValue extends Prefs {
  set: (p: Partial<Prefs>) => void;
  countryInfo: Country;
}

const KEY = 'sprout.display';
const TZ_COUNTRY: Record<string, string> = {
  'Europe/Belgrade': 'XK', 'Europe/Tirane': 'AL', 'Europe/Skopje': 'MK', 'Europe/London': 'GB', 'Europe/Dublin': 'IE',
  'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES', 'Asia/Kolkata': 'IN', 'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA',
};

function load(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return { textSize: 'normal', contrast: false, reduceMotion: false, theme: 'system', shakeToLeave: false, country: TZ_COUNTRY[tz] ?? 'OTHER', ...saved };
  } catch {
    return { textSize: 'normal', contrast: false, reduceMotion: false, theme: 'system', shakeToLeave: false, country: 'OTHER' };
  }
}

const PrefsContext = createContext<PrefsValue | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(load);
  useEffect(() => {
    const c = document.documentElement.classList;
    c.toggle('text-large', prefs.textSize === 'large');
    c.toggle('text-xlarge', prefs.textSize === 'xlarge');
    c.toggle('hc', prefs.contrast);
    c.toggle('reduce-motion', prefs.reduceMotion);
    localStorage.setItem(KEY, JSON.stringify(prefs));
    // Dark theme: chosen, or following the device. High contrast always wins.
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => c.toggle('dark', !prefs.contrast && (prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches)));
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [prefs]);
  const value = useMemo<PrefsValue>(
    () => ({ ...prefs, set: (p) => setPrefs((old) => ({ ...old, ...p })), countryInfo: countryByCode(prefs.country) }),
    [prefs],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsValue {
  const v = useContext(PrefsContext);
  if (!v) throw new Error('usePrefs outside PrefsProvider');
  return v;
}
