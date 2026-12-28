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
import { LANG_KEY } from '@/shared/lib/storage-keys';

export type { Dictionary };

export type Lang = 'ru' | 'en';

/** Загруженные словари: ru — сразу, en — отдельным чанком по требованию */
const loaded: Partial<Record<Lang, Dictionary>> = { ru };

function loadDict(lang: Lang): Promise<Dictionary> {
  const ready = loaded[lang];
  if (ready) return Promise.resolve(ready);
  if (lang === 'en') {
    return import('./en')
      .then((m) => {
        loaded.en = m.en;
        return m.en;
      })
      .catch(() => ru);
  }
  return Promise.resolve(ru);
}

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
  return loaded[current] ?? ru;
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
  // для ru словарь доступен сразу; для en — после загрузки чанка (до этого детей не рендерим)
  const [dict, setDict] = useState<Dictionary | null>(() => loaded[current] ?? null);

  useEffect(() => {
    const onChange = (): void => setLangState(current);
    listeners.push(onChange);
    return () => {
      listeners = listeners.filter((l) => l !== onChange);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadDict(lang).then((d) => {
      if (!cancelled) setDict(d);
    });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nCtx>(
    () => ({ lang, setLang, t: dict ?? ru }),
    [lang, dict],
  );

  return (
    <I18nCtx.Provider value={value}>
      {dict ? children : null}
    </I18nCtx.Provider>
  );
}

export function useI18n(): I18nCtx {
  const ctx = useContext(I18nCtx);
  if (!ctx) throw new Error('useI18n вне I18nProvider');
  return ctx;
}
