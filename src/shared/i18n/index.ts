import { ru, type Dictionary } from './ru';

/**
 * Каркас мультиязычности: сейчас один словарь (ru).
 * Чтобы добавить язык — создай словарь по образцу ru.ts,
 * добавь его в DICTS и расширь тип Lang.
 */
const DICTS = { ru } as Record<string, Dictionary>;

export type Lang = keyof typeof DICTS;

let current: Lang = 'ru';

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** Активный словарь: const t = getDict(); t.nav.dashboard */
export function getDict(): Dictionary {
  return DICTS[current];
}
