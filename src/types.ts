/** Торговая позиция в прайсе (универсальная — любой предмет игры) */
export interface Item {
  id: string;
  name: string;
  /** закупка /шт */
  buy: number;
  /** продажа /шт */
  sell: number;
  /** кол-во на складе */
  stock: number;
  /** размер лота для расчёта (100, 500, 1 — если не стакается) */
  lotSize: number;
  /** ID предмета Stalzone — если задан, позиция отслеживается на аукционе */
  auctionId: string;
  /** категория из базы — по ней грузится иконка */
  category: string;
  /** активен: сейчас скупаю/продаю этот предмет */
  active: boolean;
  /** своя иконка (data URL) — перекрывает базу и дефолтные */
  iconData: string | null;
}

/** Предмет, отслеживаемый на аукционе Stalzone (старый формат, мигрирует в items) */
export interface TrackedItem {
  auctionId: string;
  name: string;
  category: string;
}

export type DealKind = 'buy' | 'sell';

export interface Deal {
  id: string;
  /** epoch ms */
  ts: number;
  /** покупка у продавца или продажа на аукционе */
  kind: DealKind;
  /** ссылка на позицию прайса (для новых сделок) */
  itemId?: string;
  /** название позиции на момент сделки */
  itemName: string;
  qty: number;
  /** цена за штуку в этой сделке */
  price: number;
  /** buy: сумма продавцу; sell: себестоимость (средняя закупка × кол-во) */
  paid: number;
  /** buy: 0; sell: чистыми после комиссии */
  got: number;
  /** buy: 0; sell: got − paid */
  profit: number;
}

export type Theme = 'dark' | 'light' | 'emission' | 'snow';
export type Accent = 'amber' | 'green' | 'cyan' | 'red' | 'pink';
export type AdsSource = 'buy' | 'sell' | 'net';
export type AdsRound = 'exact' | 'hundred' | 'thousand';

export interface Settings {
  /** комиссия аукциона, 0..1 */
  commission: number;
  currency: string;
  theme: Theme;
  accent: Accent;
  startCapital: number;
  region: string;
  /** автообновление аукциона, сек (0 = выкл) */
  autoRefreshSec: number;
  /** объявления: строковый генератор */
  adsHeader: string;
  adsRepeats: number;
  adsSource: AdsSource;
  adsRound: AdsRound;
  /** объявления по предметам: шаблон */
  adTemplate: string;
}

export interface AppState {
  items: Item[];
  deals: Deal[];
  settings: Settings;
}

/** Запись в каталоге предметов Stalzone (индекс из stalzone-database) */
export interface CatalogEntry {
  i: string;
  c: string;
  n: string;
  e: string;
  k: string;
}

export interface Catalog {
  updated: string;
  items: CatalogEntry[];
}
