import { makeItem } from '@/entities/item/model/makeItem';
import type { Item, TrackedItem } from '@/entities/item/model/types';
import type { Deal, DealChannel, DealKind } from '@/entities/deal/model/types';
import { DEFAULT_SETTINGS, type AppState, type BuyRowDraft, type Draft, type SellDraft } from './state';

/** Канал сделки по умолчанию для старых записей — аукцион (с комиссией) */
export const dealChannel = (d: { channel?: DealChannel }): DealChannel => d.channel ?? 'auction';

const KINDS: DealKind[] = ['buy', 'sell', 'other', 'inventory'];

/** Старые отслеживаемые предметы вливаются в позиции (по auctionId, без дублей) */
export function mergeTracked(items: Item[], tracked: TrackedItem[]): void {
  for (const t of tracked) {
    if (!t.auctionId) continue;
    if (items.some((i) => i.auctionId === t.auctionId)) continue;
    items.push(makeItem({ name: t.name, auctionId: t.auctionId, category: t.category ?? '' }, 1));
  }
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/** Черновик ввода: валидация чисел, чтобы мусор не превращался в NaN-суммы */
export function normalizeDraft(raw: unknown): Draft {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Partial<Draft>;
  const buyRows: Record<string, BuyRowDraft> = {};
  if (d.buyRows && typeof d.buyRows === 'object') {
    for (const [id, rec] of Object.entries(d.buyRows)) {
      const price = num((rec as BuyRowDraft | undefined)?.price);
      const qty = num((rec as BuyRowDraft | undefined)?.qty);
      if (price < 0 || qty < 0) continue;
      buyRows[id] = { price, qty: Math.floor(qty) };
    }
  }
  let sell: SellDraft | null = null;
  if (d.sell && typeof d.sell === 'object') {
    const s = d.sell as Partial<SellDraft>;
    sell = {
      itemId: typeof s.itemId === 'string' ? s.itemId : '',
      qty: Math.max(0, Math.floor(num(s.qty))),
      amount: Math.max(0, num(s.amount)),
      channel: s.channel === 'direct' ? 'direct' : 'auction',
      commission: clamp01(num(s.commission)),
      mode: s.mode === 'gross' ? 'gross' : 'net',
      basis: s.basis === 'unit' ? 'unit' : 'total',
      // старые черновики без флага: нулевая сумма — авто, введённая — ручная
      amountAuto: typeof s.amountAuto === 'boolean' ? s.amountAuto : !(num(s.amount) > 0),
    };
  }
  return { buyRows, sell };
}

/** Миграция со старого формата (v0.1: gifts → items) */
export function migrateOld(raw: string): AppState | null {
  try {
    const p = JSON.parse(raw) as {
      gifts?: Array<{ id: string; name: string; buy: number; sell: number; stock: number; auctionId?: string }>;
      deals?: Deal[];
      settings?: Partial<AppState['settings']>;
    };
    if (!Array.isArray(p.gifts)) return null;
    const items: Item[] = p.gifts.map((g) =>
      makeItem(
        {
          id: g.id || undefined,
          name: g.name,
          buy: g.buy,
          sell: g.sell,
          stock: g.stock,
          auctionId: g.auctionId ?? '',
        },
        100,
      ),
    );
    const tracked: TrackedItem[] = p.gifts
      .filter((g) => g.auctionId)
      .map((g) => ({ auctionId: g.auctionId as string, name: g.name, category: '' }));
    mergeTracked(items, tracked);
    return {
      items,
      deals: (Array.isArray(p.deals) ? p.deals : []).map((d) => ({
        ...d,
        kind: d.kind ?? 'sell',
        channel: dealChannel(d),
      })),
      settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
      draft: { buyRows: {}, sell: null },
    };
  } catch {
    return null;
  }
}

/** Нормализация распарсенного состояния: дозаполнение полей, дефолты, вливание tracked.
 *  Возвращает null, если структура не AppState-подобная (используется и при импорте файла). */
export function normalizeState(p: Partial<AppState> & { tracked?: TrackedItem[] } | null): AppState | null {
  if (!p || typeof p !== 'object') return null;
  if (!Array.isArray(p.items) || !Array.isArray(p.deals) || !p.settings) return null;
  const items: Item[] = p.items.map((i) => makeItem(i, 100));
  mergeTracked(items, Array.isArray(p.tracked) ? p.tracked : []);
  const settings = { ...DEFAULT_SETTINGS, ...p.settings };
  // старый вариант валюты «k» убран из списка — переносим в тенге
  if (settings.currency === 'k') settings.currency = '₸';
  // защита от кривого конфига: удалённые темы/акценты (например, New) возвращаем к базовым
  const themes = ['dark', 'light', 'emission', 'snow'] as const;
  const accents = ['amber', 'green', 'cyan', 'red', 'pink'] as const;
  if (!themes.includes(settings.theme)) settings.theme = 'dark';
  if (!accents.includes(settings.accent)) settings.accent = 'amber';
  // защита от кривого конфига: комиссия — доля 0..50%
  settings.commission = Math.min(0.5, Math.max(0, num(settings.commission, 0.05)));
  return {
    items,
    deals: p.deals.map((d) => {
      const kind = KINDS.includes(d.kind) ? d.kind : 'sell';
      const qty = num(d.qty);
      return {
        ...d,
        kind,
        channel: dealChannel(d),
        qty,
        price: num(d.price),
        paid: num(d.paid),
        got: num(d.got),
        profit: num(d.profit),
        ts: num(d.ts, Date.now()),
        commission:
          typeof d.commission === 'number' ? Math.min(1, Math.max(0, d.commission)) : undefined,
        // старые записи без поля: восстанавливаем изменение остатка по типу
        stockDelta:
          typeof d.stockDelta === 'number'
            ? d.stockDelta
            : kind === 'buy'
              ? qty
              : kind === 'sell'
                ? -qty
                : kind === 'inventory'
                  ? qty
                  : 0,
        costUnit: typeof d.costUnit === 'number' ? d.costUnit : undefined,
        note: d.note,
      };
    }),
    settings,
    draft: normalizeDraft((p as Partial<AppState>).draft),
  };
}
