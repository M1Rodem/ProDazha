const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

export const money = (n: number): string => nf.format(Math.round(n));

/** Суффикс валюты; «—» (без знака) → пусто */
export const curSuffix = (cur: string): string => (cur === '—' ? '' : ` ${cur}`);

export const moneyCur = (n: number, cur: string): string => `${money(n)}${curSuffix(cur)}`;

export const pct = (x: number, digits = 1): string => `${(x * 100).toFixed(digits)}%`;

export const dt = (ts: number): string =>
  new Date(ts).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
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
