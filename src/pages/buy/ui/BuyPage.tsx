import { useEffect, useMemo, useState, type ReactElement } from 'react';
import './buy.css';
import { useApp } from '@/app/providers/StateProvider';
import { capitalOf, stockEconomics } from '@/shared/lib/calc';
import { money, moneyCur, clampNum, dt } from '@/shared/lib/format';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { toast } from '@/shared/lib/toast';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';

interface RowState {
  price: number;
  qty: number;
}

const ROWS_KEY = 'prodaza-buy-rows-v1';

function loadRows(): Record<string, RowState> {
  try {
    const raw = localStorage.getItem(ROWS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, RowState>) : {};
  } catch {
    return {};
  }
}

export default function BuyNow(): ReactElement {
  const { state, dispatch } = useApp();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  // правки по каждой позиции: цена/кол-во — сохраняются между сессиями
  const [rows, setRows] = useState<Record<string, RowState>>(loadRows);

  useEffect(() => {
    try {
      localStorage.setItem(ROWS_KEY, JSON.stringify(rows));
    } catch {
      // хранилище недоступно — работаем в памяти
    }
  }, [rows]);

  const rowFor = (id: string, fallback: number): RowState => rows[id] ?? { price: fallback, qty: 0 };
  const setRow = (id: string, fallback: number, patch: Partial<RowState>): void =>
    setRows((s) => ({ ...s, [id]: { ...(s[id] ?? { price: fallback, qty: 0 }), ...patch } }));

  const capital = capitalOf(state);
  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const buys = useMemo(() => deals.filter((d) => d.kind === 'buy'), [deals]);

  const rowsData = items
    .filter((it) => it.active)
    .map((it) => {
      const r = rowFor(it.id, it.buy);
      const sum = r.qty * r.price;
      const unitProfit = r.qty > 0 ? it.sell * (1 - comm) - r.price : 0;
      return { it, r, sum, unitProfit };
    });

  const total = rowsData.reduce((s, x) => s + x.sum, 0);
  const filled = rowsData.filter((x) => x.r.qty > 0).length;

  async function copyTotal(): Promise<void> {
    try {
      await writeText(String(Math.round(total)));
      toast('Итог скопирован — вставь продавцу в чат');
    } catch {
      toast('Не удалось скопировать итог');
    }
  }

  function clearQty(): void {
    setRows((s) => {
      const next: Record<string, RowState> = {};
      for (const it of items) next[it.id] = { price: s[it.id]?.price ?? it.buy, qty: 0 };
      return next;
    });
  }

  function recordBatch(): void {
    for (const { it, r } of rowsData) {
      if (r.qty > 0 && r.price > 0) {
        dispatch({ type: 'purchase', itemId: it.id, qty: r.qty, price: r.price });
        dispatch({ type: 'updateItem', id: it.id, patch: { buy: r.price } });
      }
    }
    toast(`Закупка записана: склад и капитал обновлены (${filled} поз.)`);
    clearQty();
  }

  return (
    <div className="page buy-page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">Скупка · введи цены и кол-во</div>
          <button className="btn" onClick={clearQty}>
            <Icon name="trash" size={14} /> Сбросить кол-во
          </button>
        </div>

        <div className="tbl-wrap">
          <table className="tbl buy-tbl">
            <thead>
              <tr>
                <th>Предмет</th>
                <th>Цена закупки /шт</th>
                <th>Кол-во, шт</th>
                <th>Сумма</th>
              </tr>
            </thead>
            <tbody>
              {rowsData.map(({ it, r, sum, unitProfit }) => (
                <tr key={it.id}>
                  <td>
                    <div className="item-cell">
                      <ItemImg
                        auctionId={it.auctionId}
                        category={it.category}
                        name={it.name}
                        size={32}
                        iconData={it.iconData}
                      />
                      <div className="buy-cell-text">
                        <div className="buy-name">{it.name}</div>
                        <div className="hint mono">
                          продаёшь по {money(it.sell)} · прибыль {unitProfit >= 0 ? '+' : ''}
                          {money(unitProfit)}/шт
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <input
                      className="in mono cell-in"
                      type="number"
                      min={0}
                      value={r.price}
                      onChange={(e) =>
                        setRow(it.id, it.buy, { price: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                  </td>
                  <td>
                    <input
                      className="in mono cell-in qty-in"
                      type="number"
                      min={0}
                      placeholder="0"
                      value={r.qty === 0 ? '' : r.qty}
                      onChange={(e) =>
                        setRow(it.id, it.buy, {
                          qty: clampNum(Math.floor(Number(e.target.value) || 0), 0, 999999),
                        })
                      }
                    />
                  </td>
                  <td>
                    <ClickNum raw={sum}>{money(sum)}</ClickNum>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="total-hero">
          <span className="total-label">К оплате продавцу:</span>
          <ClickNum raw={total}>
            <span className="total-num mono">{money(total)}</span>
          </ClickNum>
          <span className="total-cur">{cur !== '—' ? cur : ''}</span>
          {filled > 0 && <span className="hint">· {filled} поз.</span>}
          <button className="btn btn-accent" disabled={total <= 0} onClick={() => void copyTotal()}>
            <Icon name="copy" size={16} /> Копировать итог
          </button>
        </div>
      </div>

      <div className="card">
        <button
          className="btn btn-accent wide-btn"
          disabled={filled === 0}
          onClick={recordBatch}
          title="Обновит склад, капитал и среднюю закупку по каждой позиции"
        >
          <Icon name="save" size={15} /> Записать закупку в склад ({filled})
        </button>
        <div className="hint muted" style={{ marginTop: 8 }}>
          По желанию: зафиксирует закупку — склад, капитал и средняя цена обновятся. Цены введённые
          здесь запомнятся как цены прайса.
        </div>
      </div>

      <div className="stat-grid ops-strip">
        <div className="stat mini">
          <div className="stat-label">Капитал сейчас</div>
          <div className="stat-value small accent">{moneyCur(capital, cur)}</div>
        </div>
        <div className="stat mini">
          <div className="stat-label">Вложено в склад</div>
          <div className="stat-value small">{moneyCur(econ.invested, cur)}</div>
        </div>
        <div className="stat mini">
          <div className="stat-label">Ожидаемый профит склада</div>
          <div className="stat-value small accent">
            {moneyCur(econ.profit, cur)}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Последние покупки</div>        {buys.length === 0 ? (
          <div className="empty">Покупок пока нет.</div>
        ) : (
          <>
            <div className="tbl-wrap scroll-y">
              <table className="tbl zebra">
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Предмет</th>
                    <th>Кол-во</th>
                    <th>Цена/шт</th>
                    <th>Сумма</th>
                  </tr>
                </thead>
                <tbody>
                  {buys.map((d) => (
                    <tr key={d.id}>
                      <td className="muted">{dt(d.ts)}</td>
                      <td>{d.itemName}</td>
                      <td className="mono num">{d.qty} шт</td>
                      <td className="mono num">{moneyCur(d.price, cur)}</td>
                      <td className="mono num">{moneyCur(d.paid, cur)}</td>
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
