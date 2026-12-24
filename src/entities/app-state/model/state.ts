import type { Settings } from '@/entities/settings/model/types';
import type { Item } from '@/entities/item/model/types';
import type { Deal, DealChannel } from '@/entities/deal/model/types';

/** Корневое состояние приложения: прайс, журнал, настройки */
export interface AppState {
  items: Item[];
  deals: Deal[];
  settings: Settings;
}

export type Action =
  | { type: 'updateItem'; id: string; patch: Partial<Item> }
  | { type: 'addItem' }
  | { type: 'addItemWith'; item: Item }
  | { type: 'removeItem'; id: string }
  | { type: 'purchase'; itemId: string; qty: number; price: number }
  | { type: 'sell'; itemId: string; qty: number; received: number; channel: DealChannel }
  | { type: 'addDeal'; deal: Deal }
  | { type: 'removeDeal'; id: string }
  | { type: 'clearDeals' }
  | { type: 'updateSettings'; patch: Partial<Settings> }
  | { type: 'applyCapital'; value: number }
  | { type: 'addOther'; delta: number }
  | { type: 'import'; state: AppState }
  | { type: 'reset' }
  | { type: 'moveItem'; from: number; to: number };

export const DEFAULT_SETTINGS: Settings = {
  commission: 0.05,
  currency: '₽',
  theme: 'dark',
  accent: 'amber',
  startCapital: 0,
  region: 'RU',
  autoRefreshSec: 60,
  adsHeader: 'СКУПАЮ [Вступайте в мой отряд]',
  adsRepeats: 3,
  adsSource: 'buy',
  adsRound: 'thousand',
  targetDaily: 0,
  trayOnClose: true,
  adTemplate:
    'СКУПАЮ {name} ПО {buy} — дорого, сразу, много!\nПРОДАЮ {name} ОПТОМ {lot} ШТ ЗА {sell}/ШТ — выгодно, пишите!',
};
