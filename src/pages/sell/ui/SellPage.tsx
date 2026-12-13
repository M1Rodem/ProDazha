import { useState, type ReactElement } from 'react';
import './sell.css';
import { useApp } from '@/app/providers/StateProvider';
import { avgBuyPrice, capitalOf } from '@/shared/lib/calc';
import { money, moneyCur, dt } from '@/shared/lib/format';
import { Icon } from '@/shared/ui/Icon';

const QTY_PRESETS = [1, 2, 25, 50, 100, 500];

export default function SellTab(): ReactElement {
  const { state, dispatch } = useApp();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  const sellable = items.filter((it) => it.active);
  const [idx, setIdx] = useState(0);
  const [qty, setQty] = useState(0);
  const [price, setPrice] = useState(sellable[0]?.sell ?? 0);
  const [msg, setMsg] = useState('');

  const item = sellable[idx];
  const capital = capitalOf(state);
  const lotSize = item && item.lotSize > 0 ? item.lotSize : 1;
  const avg = item ? avgBuyPrice(deals, item.id) : null;

  const unit = price / lotSize; // цена всегда за лот
  const qtyCapped = item ? Math.min(Math.max(0, qty), item.stock) : 0;
  const blocked = item ? qty > item.stock : false;
  const gross = unit * qtyCapped;
  const net = gross * (1 - comm);
  const cost = item ? (avg ?? item.buy) * qtyCapped : 0;
  const profit = net - cost;
  const capitalAfter = capital + net;

  function pick(idx: number): void {
    setIdx(idx);
    const it = sellable[idx];
    if (it) setPrice(it.sell);
    setQty(0);
    setMsg('');
  }

  function doSell(): void {
    if (!item || qtyCapped <= 0 || unit <= 0) return;
    dispatch({ type: 'sell', itemId: item.id, qty: qtyCapped, price: unit });
    setMsg(`✓ Продано ${qtyCapped} шт · чистыми ${money(net)} ${cur} · профит ${money(profit)}`);
    setQty(0);
    window.setTimeout(() => setMsg(''), 2500);
  }

  const sales = deals.filter((d) => d.kind === 'sell').slice(0, 6);

  return (
    <div className="page">
      <div className="calc-grid">
        <div className="card">
          <div className="card-title">Продажа на аукционе</div>

          <label className="fld">
            <span>Позиция</span>
            <select className="in" value={idx} onChange={(e) => pick(Number(e.target.value))}>
              {sellable.map((it, i) => (
                <option key={it.id} value={i}>
                  {it.name} — склад {it.stock} шт
                </option>
              ))}
            </select>
          </label>

          <div className="fld">
            <span>Кол-во, шт {blocked && <b className="bad">— больше склада!</b>}</span>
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
                  {q}шт
                </button>
              ))}
              <button
                className={`btn chip-btn qchip ${item != null && qty === item.stock && item.stock > 0 ? 'active' : ''}`}
                disabled={!item || item.stock <= 0}
                onClick={() => setQty(item?.stock ?? 0)}
              >
                Весь склад
              </button>
            </div>
          </div>

          <div className="fld">
            <span>Цена лота ({lotSize} шт)</span>
            <input
              className="in mono"
              type="number"
              min={0}
              value={price}
              onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
            />
            <em className="hint">это {money(unit)} {cur} за 1 шт</em>
          </div>

          {blocked && (
            <div className="note bad-note">
              <Icon name="warn" size={15} />
              <span>Кол-во больше, чем на складе ({item?.stock ?? 0} шт)</span>
            </div>
          )}
        </div>

        <div className="card result">
          <div className="card-title">Итог</div>
          <div className="res-row">
            <span>Покупатель платит</span>
            <b className="mono">{moneyCur(gross, cur)}</b>
          </div>
          <div className="res-row">
            <span>Комиссия (−{Math.round(comm * 100)}%)</span>
            <b className="bad mono">−{moneyCur(gross - net, cur)}</b>
          </div>
          <div className="res-row">
            <span>Чистыми</span>
            <b className="mono">{moneyCur(net, cur)}</b>
          </div>
          <div className="res-row">
            <span>Себестоимость</span>
            <b className="mono">{moneyCur(cost, cur)}</b>
          </div>
          <div className="res-row">
            <span>Капитал после</span>
            <b className="mono">{moneyCur(capitalAfter, cur)}</b>
          </div>
          <div className="res-row profit-row">
            <span>Прибыль</span>
            <b className={`mono ${profit >= 0 ? 'ok' : 'bad'}`}>
              {profit >= 0 ? '+' : ''}
              {moneyCur(profit, cur)}
            </b>
          </div>

          <button
            className="btn btn-accent wide-btn"
            disabled={qtyCapped <= 0 || unit <= 0}
            onClick={doSell}
          >
            <Icon name="tag" size={15} /> Записать
          </button>
          {msg && <div className="note ok-note" style={{ marginTop: 10 }}>{msg}</div>}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Последние продажи</div>
        {sales.length === 0 ? (
          <div className="empty">Продаж пока нет.</div>
        ) : (
          <>
            <div className="tbl-wrap scroll-y">
              <table className="tbl zebra">
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Предмет</th>
                    <th>Кол-во</th>
                    <th>Чистыми</th>
                    <th>Профит</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((d) => (
                    <tr key={d.id}>
                      <td className="muted">{dt(d.ts)}</td>
                      <td>{d.itemName}</td>
                      <td className="mono num">{d.qty} шт</td>
                      <td className="mono num">{moneyCur(d.got, cur)}</td>
                      <td className={`mono num ${d.profit >= 0 ? 'ok' : 'bad'}`}>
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
