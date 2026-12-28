/** Чистыми за 1 шт после комиссии аукциона */
export const netPerUnit = (sell: number, comm: number): number => sell * (1 - comm);

/** Прибыль за 1 шт: продал чистыми минус закупка */
export const profitPerUnit = (buy: number, sell: number, comm: number): number =>
  netPerUnit(sell, comm) - buy;

/** Маржа = прибыль / закупка */
export const marginPct = (buy: number, sell: number, comm: number): number =>
  buy > 0 ? profitPerUnit(buy, sell, comm) / buy : 0;

export interface LotMath {
  /** покупатель платит за весь лот */
  pay: number;
  /** получишь чистыми после комиссии */
  netT: number;
  /** потрачено на закупку */
  spent: number;
  /** прибыль */
  profit: number;
}

/** Расчёт лота: qty шт куплено по buy, продано по sell */
export function lotMath(buy: number, sell: number, comm: number, qty: number): LotMath {
  const pay = sell * qty;
  const netT = pay * (1 - comm);
  const spent = buy * qty;
  return { pay, netT, spent, profit: netT - spent };
}

// ── реальный торговый цикл: закупки/продажи двигают склад и капитал ──

/** Реальный капитал: стартовый − суммы закупок + чистыми с продаж.
 *  inventory и other деньги сами по себе не двигают — корректировка остатка бесплатна. */
export function capitalOf(state: {
  settings: { startCapital: number };
  deals: { kind?: 'buy' | 'sell' | 'other' | 'inventory'; paid: number; got: number }[];
}): number {
  let c = state.settings.startCapital;
  for (const d of state.deals) {
    if (d.kind === 'buy') c -= d.paid;
    else if (d.kind === 'sell') c += d.got;
    else if (d.kind === 'other') c += d.got - d.paid;
  }
  return c;
}

/** Торговый профит: только продажи (поправки и корректировки остатка не в счёте) */
export function tradeProfit(deals: { kind?: string; profit: number }[]): number {
  let p = 0;
  for (const d of deals) if (d.kind === 'sell') p += d.profit;
  return p;
}

/** Время последнего поступления предмета на склад (закупка или приход по корректировке) */
export function lastStockInTs(
  deals: { kind?: string; itemId?: string; ts: number; qty: number }[],
  itemId?: string,
): number | null {
  if (!itemId) return null;
  let ts: number | null = null;
  for (const d of deals) {
    if (d.itemId !== itemId) continue;
    if (!(d.kind === 'buy' || (d.kind === 'inventory' && d.qty > 0))) continue;
    if (ts === null || d.ts > ts) ts = d.ts;
  }
  return ts;
}

/** Средняя цена продажи (факт, чистыми за штуку) */
export function avgSellPrice(
  deals: { kind?: string; itemId?: string; qty: number; got: number }[],
  itemId?: string,
): number | null {
  if (!itemId) return null;
  let got = 0;
  let qty = 0;
  for (const d of deals) {
    if (d.kind === 'sell' && d.itemId === itemId) {
      got += d.got;
      qty += d.qty;
    }
  }
  return qty > 0 ? got / qty : null;
}

/** Себестоимость единицы текущего остатка (скользящая средняя по истории сделок).
 *  Закупки и платный приход увеличивают количество и стоимость;
 *  продажи и списания уменьшают количество и снимают стоимость по средней.
 *  Транзитные продажи снимают себестоимость только с единиц, которые были на складе.
 *  Если остаток по истории нулевой — возвращаем последнюю известную среднюю
 *  (для отображения), иначе null. */
export function avgBuyPrice(
  deals: {
    kind?: 'buy' | 'sell' | 'other' | 'inventory';
    itemId?: string;
    paid: number;
    qty: number;
    price?: number;
    ts?: number;
  }[],
  itemId?: string,
): number | null {
  if (!itemId) return null;
  const rows = deals
    .map((d, idx) => ({ d, idx }))
    .filter(
      ({ d }) =>
        d.itemId === itemId &&
        (d.kind === 'buy' || d.kind === 'sell' || d.kind === 'inventory'),
    )
    // хронология: старые сначала; при равном ts сохраняем исходный порядок (старшие индексы — старее)
    .sort((a, b) => (a.d.ts ?? 0) - (b.d.ts ?? 0) || b.idx - a.idx);

  let qty = 0;
  let cost = 0;
  let lastUnit: number | null = null;

  for (const { d } of rows) {
    if (d.kind === 'buy') {
      qty += d.qty;
      cost += d.paid > 0 ? d.paid : (d.price ?? 0) * d.qty;
    } else if (d.kind === 'inventory') {
      if (d.qty >= 0) {
        // приход: стоимость единицы — в price (0 = бесплатно)
        qty += d.qty;
        cost += (d.price ?? 0) * d.qty;
      } else {
        const take = Math.min(-d.qty, qty);
        const unit = qty > 0 ? cost / qty : 0;
        qty -= take;
        cost -= unit * take;
      }
    } else {
      // продажа: снимаем себестоимость только с единиц, которые были на складе
      const take = Math.min(d.qty, qty);
      const unit = qty > 0 ? cost / qty : 0;
      qty -= take;
      cost -= unit * take;
    }
    if (qty > 0) lastUnit = cost / qty;
    if (qty <= 0) {
      qty = 0;
      cost = 0;
    }
  }
  return qty > 0 ? cost / qty : lastUnit;
}

/** Себестоимость единицы склада: средняя закупка из сделок (взвешенная), иначе прайс */
export function itemCostBasis(
  item: { id: string; buy: number },
  deals: { kind?: 'buy' | 'sell' | 'other' | 'inventory'; itemId?: string; paid: number; qty: number }[],
): number {
  return avgBuyPrice(deals, item.id) ?? item.buy;
}

/** Вложено в склад и ожидаемый профит при продаже всего по ценам прайса */
export function stockEconomics(
  items: { id: string; buy: number; sell: number; stock: number }[],
  deals: { kind?: 'buy' | 'sell' | 'other' | 'inventory'; itemId?: string; paid: number; qty: number }[],
  comm: number,
): { invested: number; netAll: number; profit: number } {
  let invested = 0;
  let netAll = 0;
  for (const i of items) {
    const stock = Math.max(0, i.stock);
    invested += itemCostBasis(i, deals) * stock;
    netAll += netPerUnit(i.sell, comm) * stock;
  }
  return { invested, netAll, profit: netAll - invested };
}

export type MarginTone = 'bad' | 'warn' | 'ok' | 'gold';

/** Цветовая оценка маржи */
export function marginTone(m: number): MarginTone {
  if (m <= 0) return 'bad';
  if (m < 0.2) return 'warn';
  if (m < 0.5) return 'ok';
  return 'gold';
}

/** Минимальная цена продажи, чтобы выйти в ноль (с учётом комиссии) */
export const breakEvenSell = (buy: number, comm: number): number =>
  comm < 1 ? buy / (1 - comm) : buy;
