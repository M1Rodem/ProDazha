export type DealKind = 'buy' | 'sell' | 'other' | 'inventory';
export type DealChannel = 'auction' | 'direct';

export interface Deal {
  id: string;
  /** epoch ms */
  ts: number;
  /** покупка у продавца, продажа, поправка капитала или корректировка остатка */
  kind: DealKind;
  /** канал сделки: на аукционе (с комиссией) или напрямую (без) */
  channel: DealChannel;
  /** ссылка на позицию прайса (для новых сделок) */
  itemId?: string;
  /** название позиции на момент сделки */
  itemName: string;
  /** qty: buy/sell — кол-во; inventory — знаковая дельта остатка; other — 0 */
  qty: number;
  /** цена за штуку в этой сделке */
  price: number;
  /** buy: сумма продавцу; sell: себестоимость (средняя закупка × кол-во) */
  paid: number;
  /** buy: 0; sell: чистыми после комиссии; other: приход */
  got: number;
  /** buy: 0; sell: got − paid */
  profit: number;
  /** фактическая ставка комиссии этой сделки (0..1), если применялась */
  commission?: number;
  /** изменение остатка, применённое сделкой (для отката при удалении/правке) */
  stockDelta?: number;
  /** себестоимость единицы в момент продажи (для корректной правки сделки) */
  costUnit?: number;
  /** комментарий: причина корректировки остатка / поправки капитала */
  note?: string;
}
