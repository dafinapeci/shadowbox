// Minimal i18n: a dictionary per language, {param} interpolation, and a React context.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { en, type Dict, type Key } from './en';
import { sq } from './sq';
import { es } from './es';

export const LOCALES = { en: 'English', sq: 'Shqip', es: 'Español' } as const;
export type Locale = keyof typeof LOCALES;

const DICTS: Record<Locale, Dict> = { en, sq, es };
const STORAGE_KEY = 'sprout.lang';

export type TFunction = (key: Key, params?: Record<string, string | number>) => string;

export function translate(locale: Locale, key: Key, params?: Record<string, string | number>): string {
  const template = DICTS[locale][key] ?? en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => (name in params ? String(params[name]) : `{${name}}`));
}

function initialLocale(): Locale {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  if (saved && saved in LOCALES) return saved as Locale;
  const nav = typeof navigator !== 'undefined' ? navigator.language.slice(0, 2) : 'en';
  return nav in LOCALES ? (nav as Locale) : 'en';
}

interface I18nValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: TFunction;
  formatDate: (iso: string, withTime?: boolean) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

const INTL: Record<Locale, string> = { en: 'en-GB', sq: 'sq-AL', es: 'es-ES' };

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale,
      t: (key, params) => translate(locale, key, params),
      formatDate: (iso, withTime = true) => {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return iso;
        return d.toLocaleString(INTL[locale], {
          day: 'numeric', month: 'short', year: 'numeric',
          ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
        });
      },
    }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
