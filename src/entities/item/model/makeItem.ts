import { uid } from '@/shared/lib/format';
import type { Item } from './types';

/** Единая точка создания торговой позиции: один набор дефолтов на всё приложение.
 *  defaultLot — размер лота для этого пути создания (подарки/миграция — 100, обычные позиции — 1). */
export function makeItem(patch: Partial<Item>, defaultLot = 1): Item {
  return {
    id: patch.id ?? uid(),
    name: patch.name ?? 'Новая позиция',
    buy: patch.buy ?? 0,
    sell: patch.sell ?? 0,
    stock: Math.max(0, Math.floor(patch.stock ?? 0)),
    lotSize: patch.lotSize ?? defaultLot,
    auctionId: patch.auctionId ?? '',
    category: patch.category ?? '',
    active: patch.active ?? true,
    iconData: patch.iconData ?? null,
  };
}
