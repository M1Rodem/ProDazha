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
