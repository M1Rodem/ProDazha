import type { Settings } from '@/entities/settings/model/types';
import type { Item } from '@/entities/item/model/types';
import type { Deal, DealChannel } from '@/entities/deal/model/types';

/** Черновик ввода: строки Скупки и форма Продажи. Живёт в состоянии —
 *  значит попадает в бэкапы, экспорт конфига и восстановление. */
export interface BuyRowDraft {
  price: number;
  qty: number;
}

/** Куда введена сумма продажи: за всю сделку или за штуку */
export type SellBasis = 'total' | 'unit';
/** Что означает введённая сумма: получил чистыми или платит покупатель */
export type SellMode = 'net' | 'gross';

export interface SellDraft {
  itemId: string;
  qty: number;
  amount: number;
  channel: DealChannel;
  /** ставка комиссии этой сделки (0..1) */
  commission: number;
  mode: SellMode;
  basis: SellBasis;
  /** сумма автозаполняется из цены Склада при смене кол-ва/канала, пока её не изменили вручную */
  amountAuto: boolean;
}

export interface Draft {
  buyRows: Record<string, BuyRowDraft>;
  sell: SellDraft | null;
}

export const EMPTY_DRAFT: Draft = { buyRows: {}, sell: null };

/** Корневое состояние приложения: прайс, журнал, настройки, черновики */
export interface AppState {
  items: Item[];
  deals: Deal[];
  settings: Settings;
  draft: Draft;
}

export type Action =
  | { type: 'updateItem'; id: string; patch: Partial<Item> }
  | { type: 'addItem' }
  | { type: 'addItemWith'; item: Item }
  | { type: 'removeItem'; id: string }
  | { type: 'purchase'; itemId: string; qty: number; price: number }
  | { type: 'sell'; itemId: string; qty: number; received: number; channel: DealChannel; commission?: number }
  | { type: 'addDeal'; deal: Deal }
  | { type: 'removeDeal'; id: string }
  | { type: 'updateDeal'; id: string; patch: Partial<Pick<Deal, 'qty' | 'price' | 'got' | 'channel' | 'note' | 'commission' | 'ts'>> }
  | { type: 'repeatDeal'; id: string; newId?: string }
  | { type: 'stockAdjust'; itemId: string; delta: number; note?: string }
  | { type: 'clearDeals' }
  | { type: 'updateSettings'; patch: Partial<Settings> }
  | { type: 'applyCapital'; value: number }
  | { type: 'addOther'; delta: number; note?: string }
  | { type: 'setBuyRow'; id: string; patch: Partial<BuyRowDraft> }
  | { type: 'clearBuyQty' }
  | { type: 'setSellDraft'; draft: SellDraft | null }
  | { type: 'import'; state: AppState }
  | { type: 'reset' }
  | { type: 'moveItem'; from: number; to: number };

/** Дефолтные тексты объявлений (русские): в EN-интерфейсе заменяются на английские из словаря */
export const RU_ADS_HEADER = 'СКУПАЮ [Вступайте в мой отряд]';
export const RU_ADS_TEMPLATE =
  'СКУПАЮ {name} ПО {buy} — дорого, сразу, много!\nПРОДАЮ {name} ОПТОМ {lot} ШТ ЗА {sell}/ШТ — выгодно, пишите!';

export const DEFAULT_SETTINGS: Settings = {
  commission: 0.05,
  currency: '₽',
  theme: 'dark',
  accent: 'amber',
  startCapital: 0,
  region: 'RU',
  autoRefreshSec: 60,
  adsHeader: RU_ADS_HEADER,
  adsRepeats: 3,
  adsSource: 'buy',
  adsRound: 'thousand',
  targetDaily: 0,
  trayOnClose: true,
  hideSupportSidebar: false,
  autoBackup: true,
  showBadges: true,
  smoothMotion: true,
  adTemplate: RU_ADS_TEMPLATE,
};
