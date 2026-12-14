import { useEffect, useState, type ReactElement } from 'react';
import './sell.css';
import { useApp } from '@/entities/app-state';
import { avgBuyPrice, capitalOf } from '@/shared/lib/calc';
import { money, moneyCur, dt, clampNum, curSuffix } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { useI18n } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { Icon } from '@/shared/ui/Icon';
import Select from '@/shared/ui/Select';
import { breakEvenSell } from '@/shared/lib/calc';
import type { NavFocus } from '@/shared/lib/nav';

const QTY_PRESETS = [1, 2, 25, 50, 100, 500];

/** размер лота предмета (1, если не задан/некорректен) */
function lotUnitsOf(it?: { lotSize: number }): number {
  return it && it.lotSize > 0 ? it.lotSize : 1;
}

interface Props {
  go(tab: string, focus?: NavFocus): void;
  /** выбрать позицию при переходе с другой вкладки (например, со Склада) */
  focusItem?: string;
  onFocused?(): void;
}

export default function SellPage({ go, focusItem, onFocused }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  const sellable = items.filter((it) => it.active);
  const [idx, setIdx] = useState(0);
  const [qty, setQty] = useState(0);
  // цена лота: цена за весь лот (sell за шт × размер лота)
  const [price, setPrice] = useState(() =>
    sellable[0] ? sellable[0].sell * lotUnitsOf(sellable[0]) : 0,
  );

  const item = sellable[idx];
  const capital = capitalOf(state);
  const lotSize = item && item.lotSize > 0 ? item.lotSize : 1;
  const avg = item ? avgBuyPrice(deals, item.id) : null;

  const unit = price / lotSize; // цена за 1 шт при продаже лотом
  const qtyCapped = item ? Math.min(Math.max(0, qty), item.stock) : 0;
  const blocked = item ? qty > item.stock : false;
  const gross = unit * qtyCapped;
  const net = gross * (1 - comm);
  const cost = item ? (avg ?? item.buy) * qtyCapped : 0;
  const profit = net - cost;
  const capitalAfter = capital + net;

  // если выбранный предмет исчез (удалён/деактивирован) — сброс на первый доступный
  useEffect(() => {
    if (idx >= sellable.length && sellable.length > 0) {
      setIdx(0);
      setPrice(sellable[0].sell * lotUnitsOf(sellable[0]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, sellable.length]);

  // переход с другой вкладки (например, со Склада): выбрать нужную позицию
  useEffect(() => {
    if (!focusItem) return;
    const i = sellable.findIndex((x) => x.id === focusItem);
    if (i >= 0) pick(i);
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusItem]);

  function pick(idx: number): void {
    setIdx(idx);
    const it = sellable[idx];
    if (it) setPrice(it.sell * lotUnitsOf(it));
    setQty(0);
  }

  function doSell(): void {
    if (!item || qtyCapped <= 0 || unit <= 0) return;
    dispatch({ type: 'sell', itemId: item.id, qty: qtyCapped, price: unit });
    toast(t.toasts.sold(qtyCapped, moneyCur(net, cur), money(profit)));
    setQty(0);
  }

  const sales = deals.filter((d) => d.kind === 'sell').slice(0, 6);

  return (
    <div className="page">
      <div className="calc-grid">
        <div className="card">
          <div className="card-title">{t.sell.title}</div>

          <div className="fld">
            <span>{t.sell.position}</span>
            <Select
              value={item?.id ?? ''}
              options={
                sellable.length > 0
                  ? sellable.map((it) => ({ value: it.id, label: t.sell.optionStock(it.name, it.stock) }))
                  : [{ value: '', label: t.sell.noPositions }]
              }
              onChange={(id) => pick(sellable.findIndex((x) => x.id === id))}
            />
          </div>

          <div className="fld">
            <span>
              {t.sell.qty} {blocked && <b className="bad">{t.sell.qtyOver}</b>}
            </span>
            <div className="qty-line">
              <input
                className="in mono qty-input"
                type="number"
                min={0}
                placeholder="0"
                value={qty === 0 ? '' : qty}
                onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              />
              {QTY_PRESETS.map((q) => (
                <button
                  key={q}
                  className={`btn chip-btn qchip ${qty === q ? 'active' : ''}`}
                  onClick={() => setQty(q)}
                >
                  {q}
                  {t.sell.pcs}
                </button>
              ))}
              <button
                className={`btn chip-btn qchip ${item != null && qty === item.stock && item.stock > 0 ? 'active' : ''}`}
                disabled={!item || item.stock <= 0}
                onClick={() => setQty(item?.stock ?? 0)}
              >
                {t.sell.allStock}
              </button>
            </div>
          </div>

          <div className="two-col">
            <div className="fld">
              <span>{t.sell.lotPrice(lotSize)}</span>
              <input
                className="in mono"
                type="number"
                min={0}
                value={price === 0 ? '' : price}
                onChange={(e) => {
                  const p = Math.max(0, Number(e.target.value) || 0);
                  setPrice(p);
                  // цена лота сразу становится прайс-ценой продажи (за шт)
                  if (item) {
                    dispatch({ type: 'updateItem', id: item.id, patch: { sell: p / lotSize } });
                  }
                }}
              />
              <em className="hint">
                {t.sell.priceHint(`${money(unit)}${curSuffix(cur)}`, t.sell.pcs)}
              </em>
              {item && item.buy > 0 && (
                <em className="hint accent">
                  {t.sell.breakEvenHint(
                    money(breakEvenSell(item.buy, comm) * lotSize),
                    money(breakEvenSell(item.buy, comm)),
                  )}
                </em>
              )}
            </div>
            <div className="fld">
              <span>{t.sell.commissionField}</span>
              <input
                className="in mono"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={Math.round(comm * 1000) / 10 || ''}
                onChange={(e) =>
                  dispatch({
                    type: 'updateSettings',
                    patch: { commission: clampNum(Number(e.target.value) / 100, 0, 0.5) },
                  })
                }
              />
              <em className="hint">
                {t.sell.commissionHint(moneyCur(unit * comm, cur), t.sell.pcs)}
              </em>
            </div>
          </div>

          {blocked && (
            <div className="note bad-note">
              <Icon name="warn" size={15} />
              <span>{t.sell.overStock(item?.stock ?? 0)}</span>
            </div>
          )}
        </div>

        <div className="card result">
          <div className="card-title">{t.sell.resultTitle}</div>
          <div className="res-row">
            <span>{t.sell.buyerPays}</span>
            <b className="mono">{moneyCur(gross, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.commission(Math.round(comm * 100))}</span>
            <b className="bad mono">−{moneyCur(gross - net, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.net}</span>
            <b className="mono">{moneyCur(net, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.cost}</span>
            <b className="mono">{moneyCur(cost, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.capitalAfter}</span>
            <b className="mono">{moneyCur(capitalAfter, cur)}</b>
          </div>
          <div className="res-row profit-row">
            <span>{t.sell.profit}</span>
            <b className="mono accent">
              {profit >= 0 ? '+' : ''}
              {moneyCur(useCountUp(profit), cur)}
            </b>
          </div>

          <button
            className="btn btn-accent wide-btn"
            disabled={qtyCapped <= 0 || unit <= 0}
            onClick={doSell}
          >
            <Icon name="tag" size={15} /> {t.sell.record}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-title">{t.sell.recentTitle}</div>
        {sales.length === 0 ? (
          <div className="empty">{t.sell.recentEmpty}</div>
        ) : (
          <>
            <div className="tbl-wrap scroll-y">
              <table className="tbl zebra">
                <thead>
                  <tr>
                    <th>{t.sell.thDate}</th>
                    <th>{t.sell.thItem}</th>
                    <th>{t.sell.thQty}</th>
                    <th>{t.sell.thPrice}</th>
                    <th>{t.sell.thNet}</th>
                    <th>{t.sell.thProfit}</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((d) => (
                    <tr
                      key={d.id}
                      data-deal-id={d.id}
                      className="row-link"
                      title={t.common.openInJournal}
                      onClick={() => go('journal', { deal: d.id })}
                    >
                      <td className="muted">{dt(d.ts)}</td>
                      <td>{d.itemName}</td>
                      <td className="mono num">
                        {d.qty} {t.sell.pcs}
                      </td>
                      <td className="mono num">{moneyCur(d.price, cur)}</td>
                      <td className="mono num">{d.got > 0 ? moneyCur(d.got, cur) : '—'}</td>
                      <td className="mono num accent">
                        {d.profit >= 0 ? '+' : ''}
                        {moneyCur(d.profit, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
