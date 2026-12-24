export type DealKind = 'buy' | 'sell' | 'other';
export type DealChannel = 'auction' | 'direct';

export interface Deal {
  id: string;
  /** epoch ms */
  ts: number;
  /** покупка у продавца или продажа на аукционе */
  kind: DealKind;
  /** канал сделки: на аукционе (с комиссией) или напрямую (без) */
  channel: DealChannel;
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
