import { useMemo, useState, type ReactElement } from 'react';
import { useApp } from '../state';
import { avgBuyPrice, stockEconomics } from '../lib/calc';
import { money, moneyCur } from '../lib/format';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import ItemImg from './ItemImg';

function ClickNum({ raw, children }: { raw: number; children: React.ReactNode }): ReactElement {
  const [flash, setFlash] = useState(false);
  return (
    <span
      className={`click-copy mono ${flash ? 'flash' : ''}`}
      title="Клик — скопировать число"
      onClick={async () => {
        try {
          await writeText(String(Math.round(raw)));
          setFlash(true);
          window.setTimeout(() => setFlash(false), 800);
        } catch {
          setFlash(false);
        }
      }}
    >
      {children}
    </span>
  );
}

export default function Stock(): ReactElement {
  const { state, dispatch } = useApp();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;
  const [onlyStocked, setOnlyStocked] = useState(true);

  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const stockedCount = items.filter((i) => i.active && i.stock > 0).length;
  const stockedUnits = items.reduce((s, i) => s + Math.max(0, i.stock), 0);

  const rows = useMemo(() => {
    return items
      .filter((it) => it.active)
      .map((it) => {
        const avg = avgBuyPrice(deals, it.id) ?? it.buy;
        const stock = Math.max(0, it.stock);
        const invested = avg * stock;
        const netAll = it.sell * (1 - comm) * stock;
        const profit = netAll - invested;
        return { it, avg, stock, invested, netAll, profit };
      })
      .filter((r) => (onlyStocked ? r.stock > 0 : true))
      .sort((a, b) => b.invested - a.invested);
  }, [items, deals, comm, onlyStocked]);

  return (
    <div className="page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">Склад · закупки минус продажи</div>
          <div className="head-controls">
            <button className="btn" onClick={() => setOnlyStocked((v) => !v)}>
              {onlyStocked ? 'Показать все' : 'Только со складом'}
            </button>
          </div>
        </div>

        <div className="stat-grid kpi">
          <div className="stat mini">
            <div className="stat-label">Позиций со складом</div>
            <div className="stat-value small">
              {stockedCount} / {items.length}
            </div>
          </div>
          <div className="stat mini">
            <div className="stat-label">Всего шт</div>
            <div className="stat-value small">{stockedUnits}</div>
          </div>
          <div className="stat mini">
            <div className="stat-label">Вложено</div>
            <div className="stat-value small">{moneyCur(econ.invested, cur)}</div>
          </div>
          <div className="stat mini">
            <div className="stat-label">Ожидаемый профит</div>
            <div className={`stat-value small ${econ.profit >= 0 ? 'ok' : 'bad'}`}>
              {moneyCur(econ.profit, cur)}
            </div>
          </div>
        </div>
      </div>

      <div className="price-grid big-cards">
        {rows.map((r) => (
          <div className="card stock-card" key={r.it.id}>
            <div className="pos-head">
              <ItemImg
                auctionId={r.it.auctionId}
                category={r.it.category}
                name={r.it.name}
                size={48}
                iconData={r.it.iconData}
              />
              <input
                className="in pos-name"
                value={r.it.name}
                onChange={(e) =>
                  dispatch({ type: 'updateItem', id: r.it.id, patch: { name: e.target.value } })
                }
              />
            </div>

            <div className="stock-count-row">
              <span className="stock-count">
                СКЛАД: <ClickNum raw={r.stock}><b>{r.stock}</b></ClickNum> шт
              </span>
              <span className="stock-slash">/</span>
              <span className="stock-avg">средняя цена: <ClickNum raw={r.avg}>{money(r.avg)}</ClickNum></span>
            </div>

            <div className="pos-inputs">
              <label className="pos-fld">
                <span>Продажа /шт</span>
                <input
                  className="in mono"
                  type="number"
                  value={r.it.sell}
                  onChange={(e) =>
                    dispatch({ type: 'updateItem', id: r.it.id, patch: { sell: Number(e.target.value) } })
                  }
                />
              </label>
              <label className="pos-fld">
                <span>Лот, шт</span>
                <input
                  className="in mono"
                  type="number"
                  min={1}
                  value={r.it.lotSize}
                  onChange={(e) =>
                    dispatch({
                      type: 'updateItem',
                      id: r.it.id,
                      patch: { lotSize: Math.max(1, Math.floor(Number(e.target.value) || 1)) },
                    })
                  }
                />
              </label>
            </div>

            <div className="stock-econ mono">
              <div className="econ-col">
                <span className="econ-label muted">Вложено / <ClickNum raw={r.invested}>{money(r.invested)}</ClickNum></span>
              </div>
              <div className="econ-col">
                <span className="econ-label muted">Чистыми за всё / <ClickNum raw={r.netAll}>{money(r.netAll)}</ClickNum></span>
              </div>
            </div>

            <div className={`stock-profit ${r.profit >= 0 ? 'is-ok' : 'is-bad'}`}>
              <span>Ожидаемый профит</span>
              <ClickNum raw={r.profit}>
                <b className="mono">
                  {r.profit >= 0 ? '+' : ''}
                  {money(r.profit)} {cur}
                </b>
              </ClickNum>
            </div>
          </div>
        ))}
      </div>

      {rows.length === 0 && (
        <div className="card empty">
          Склад пуст. Закупи позиции на вкладке «Скупка» (кнопка «Записать закупку в склад») — они
          появятся здесь.
        </div>
      )}
    </div>
  );
}
