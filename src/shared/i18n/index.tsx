import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type ReactElement,
} from 'react';
import { ru, type Dictionary } from './ru';
import { en } from './en';
import { LANG_KEY } from '@/shared/lib/storage-keys';

export type { Dictionary };

const DICTS: Record<Lang, Dictionary> = { ru, en };

export type Lang = 'ru' | 'en';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'ru' || saved === 'en') return saved;
  } catch {
    // хранилище недоступно
  }
  return 'ru';
}

let current: Lang = initialLang();
let listeners: Array<() => void> = [];

export function setLang(lang: Lang): void {
  current = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // хранилище недоступно
  }
  listeners.forEach((l) => l());
}

export function getLang(): Lang {
  return current;
}

/** Словарь без подписки — для кода вне React */
export function getDict(): Dictionary {
  return DICTS[current];
}

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** активный словарь: t.nav.dashboard, t.buy.hint(...) */
  t: Dictionary;
}

const I18nCtx = createContext<I18nCtx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }): ReactElement {
  const [lang, setLangState] = useState<Lang>(current);

  useEffect(() => {
    const onChange = (): void => setLangState(current);
    listeners.push(onChange);
    return () => {
      listeners = listeners.filter((l) => l !== onChange);
    };
  }, []);

  const value = useMemo<I18nCtx>(
    () => ({ lang, setLang, t: DICTS[lang] }),
    [lang],
  );

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n(): I18nCtx {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error('useI18n вне I18nProvider');
  return ctx;
}
