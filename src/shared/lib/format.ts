import { getLang } from '@/shared/i18n';

/** Форматирование чисел и дат зависит от языка интерфейса (RU / EN) */
const loc = (): string => (getLang() === 'en' ? 'en-US' : 'ru-RU');

const nfCache = new Map<string, Intl.NumberFormat>();
function nf(digits: number): Intl.NumberFormat {
  const key = `${loc()}-${digits}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(loc(), { maximumFractionDigits: digits });
    nfCache.set(key, f);
  }
  return f;
}

export const money = (n: number): string => nf(0).format(Math.round(n));

/** Дробное число (комиссия, дробные цены и суммы) — до 2 знаков по умолчанию */
export const moneyDecimal = (n: number, digits = 2): string => nf(digits).format(n);

/** Суффикс валюты; «—» (без знака) → пусто */
export const curSuffix = (cur: string): string => (cur === '—' ? '' : ` ${cur}`);

export const moneyCur = (n: number, cur: string): string => `${money(n)}${curSuffix(cur)}`;

export const moneyCurDecimal = (n: number, cur: string, digits = 2): string =>
  `${moneyDecimal(n, digits)}${curSuffix(cur)}`;

export const pct = (x: number, digits = 1): string => `${nf(digits).format(x * 100)}%`;

export const dt = (ts: number): string =>
  new Date(ts).toLocaleString(loc(), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

export const uid = (): string =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

/** «осталось 2ч 15м» по ISO-строке времени окончания лота; labels — t.timeLeft из словаря */
export function timeLeft(
  endIso: string,
  labels: { done: string; d: string; h: string; m: string },
): string {
  const ms = new Date(endIso).getTime() - Date.now();
  if (ms <= 0) return labels.done;
  const m = Math.floor(ms / 60000);
  const h = Math.floor(m / 60);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d}${labels.d} ${h % 24}${labels.h}`;
  }
  if (h > 0) return `${h}${labels.h} ${m % 60}${labels.m}`;
  return `${m}${labels.m}`;
}

export const clampNum = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

/** 16500 → «16.500» (точки как разделители разрядов — формат игрового чата) */
export const dot = (n: number): string =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Округление для объявлений */
export function roundForAds(v: number, mode: 'exact' | 'hundred' | 'thousand'): number {
  if (mode === 'hundred') return Math.floor(v / 100) * 100;
  if (mode === 'thousand') return Math.floor(v / 1000) * 1000;
  return v;
}
