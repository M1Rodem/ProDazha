import { makeItem } from '@/entities/item/model/makeItem';
import type { Item, TrackedItem } from '@/entities/item/model/types';
import type { Deal, DealChannel } from '@/entities/deal/model/types';
import { DEFAULT_SETTINGS, type AppState } from './state';

/** Канал сделки по умолчанию для старых записей — аукцион (с комиссией) */
export const dealChannel = (d: { channel?: DealChannel }): DealChannel => d.channel ?? 'auction';

/** Старые отслеживаемые предметы вливаются в позиции (по auctionId, без дублей) */
export function mergeTracked(items: Item[], tracked: TrackedItem[]): void {
  for (const t of tracked) {
    if (!t.auctionId) continue;
    if (items.some((i) => i.auctionId === t.auctionId)) continue;
    items.push(makeItem({ name: t.name, auctionId: t.auctionId, category: t.category ?? '' }, 1));
  }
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
  return {
    items,
    deals: p.deals.map((d) => ({ ...d, kind: d.kind ?? 'sell', channel: dealChannel(d) })),
    settings: { ...DEFAULT_SETTINGS, ...p.settings },
  };
}
