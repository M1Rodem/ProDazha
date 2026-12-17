import { useEffect, useMemo, useState, type KeyboardEvent, type ReactElement } from 'react';
import './buy.css';
import { useApp } from '@/entities/app-state';
import { capitalOf, stockEconomics, marginPct } from '@/shared/lib/calc';
import { money, moneyCur, clampNum, dt, pct } from '@/shared/lib/format';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { toast } from '@/shared/lib/toast';
import { useCountUp } from '@/shared/lib/useCountUp';
import { useI18n } from '@/shared/i18n';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';
import ClickNum from '@/shared/ui/ClickNum';
import ItemInfoModal from '@/features/items-manager/ui/ItemInfoModal';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import { BUY_ROWS_KEY } from '@/shared/lib/storage-keys';
import type { NavFocus } from '@/shared/lib/nav';

interface RowState {
  price: number;
  qty: number;
}

function loadRows(): Record<string, RowState> {
  try {
    const raw = localStorage.getItem(BUY_ROWS_KEY);
    if (!raw) return {};
    // валидация: мусор в localStorage не должен превращаться в NaN-суммы
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, RowState> = {};
    for (const [id, rec] of Object.entries(parsed)) {
      if (!rec || typeof rec !== 'object') continue;
      const price = Number((rec as Partial<RowState>).price);
      const qty = Number((rec as Partial<RowState>).qty);
      if (!Number.isFinite(price) || !Number.isFinite(qty) || price < 0 || qty < 0) continue;
      out[id] = { price, qty };
    }
    return out;
  } catch {
    return {};
  }
}

export default function BuyPage({ go, focusItem, onFocused }: { go(tab: string, focus?: NavFocus): void; focusItem?: string; onFocused?(): void }): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;
  // модалка предмета: кривые, средние, статистика
  const [infoId, setInfoId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoItem = infoId ? items.find((i) => i.id === infoId) ?? null : null;

  // подсветка ряда закупки при переходе из модалки предмета
  useFocusScroll({
    focusKey: focusItem,
    onFocused,
    css: (id) => `.buy-tbl tbody tr[data-item-id="${CSS.escape(id)}"]`,
    className: 'flash-row',
    keep: false,
  });

  // подсветка ряда закупки при переходе из модалки предмета
  useFocusScroll({
    focusKey: focusItem,
    onFocused,
    css: (id) => `.buy-tbl tbody tr[data-item-id="${CSS.escape(id)}"]`,
    className: 'flash-row',
    keep: false,
  });

  // правки по каждой позиции: цена/кол-во — сохраняются между сессиями (debounce 300мс)
  const [rows, setRows] = useState<Record<string, RowState>>(loadRows);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(BUY_ROWS_KEY, JSON.stringify(rows));
      } catch {
        // хранилище недоступно — работаем в памяти
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [rows]);

  const rowFor = (id: string, fallback: number): RowState => rows[id] ?? { price: fallback, qty: 0 };
  const setRow = (id: string, fallback: number, patch: Partial<RowState>): void =>
    setRows((s) => ({ ...s, [id]: { ...(s[id] ?? { price: fallback, qty: 0 }), ...patch } }));

  /** Enter/Tab — переход на соседнюю строку в пределах того же столбца (Shift — вверх) */
  function colJump(e: KeyboardEvent<HTMLInputElement>, col: 'price' | 'qty', row: number): void {
    if (e.key !== 'Enter' && e.key !== 'Tab') return;
    e.preventDefault();
    const dir = e.shiftKey ? -1 : 1;
    const next = document.querySelector<HTMLInputElement>(
      `[data-col="${col}"][data-row="${row + dir}"]`,
    );
    if (next) {
      next.focus();
      next.select();
    }
  }

  const capital = capitalOf(state);
  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const buys = useMemo(() => deals.filter((d) => d.kind === 'buy'), [deals]);

  const rowsData = items
    .filter((it) => it.active)
    .map((it) => {
      const r = rowFor(it.id, it.buy);
      const sum = r.qty * r.price;
      const unitProfit = it.sell > 0 ? it.sell * (1 - comm) - r.price : null;
      // маржа за шт: чистыми с продажи минус закупка; прочерк, если нет цены продажи или закупки
      const margin =
        it.sell > 0 && r.price > 0 ? it.sell * (1 - comm) - r.price : null;
      return { it, r, sum, unitProfit, margin };
    });

  const total = rowsData.reduce((s, x) => s + x.sum, 0);
  const filled = rowsData.filter((x) => x.r.qty > 0).length;

  // бейдж на вкладке «Скупка»: есть незаписанные позиции
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('buy-pending', { detail: filled }));
  }, [filled]);

  async function copyTotal(): Promise<void> {
    try {
      await writeText(String(Math.round(total)));
      toast(t.toasts.copiedTotal);
    } catch {
      toast(t.toasts.copyFail);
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
    toast(t.buy.recorded(filled));
    clearQty();
  }

  return (
    <div className="page buy-page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">{t.buy.title}</div>
          <button className="btn" onClick={clearQty}>
            <Icon name="trash" size={14} /> {t.buy.resetQty}
          </button>
        </div>

        <div className="tbl-wrap">
          <table className="tbl zebra buy-tbl">
            <thead>
              <tr>
                <th>{t.buy.thItem}</th>
                <th>{t.buy.thPrice}</th>
                <th>{t.buy.thQty}</th>
                <th>{t.buy.thSum}</th>
                <th>{t.buy.thMargin}</th>
              </tr>
            </thead>
            <tbody>
              {rowsData.map(({ it, r, sum, unitProfit, margin }, row) => (
                <tr key={it.id} data-item-id={it.id}>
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
                        <div
                          className="buy-name clickable"
                          title={t.itemInfo.openTitle}
                          onClick={() => {
                        setInfoId(it.id);
                        setInfoOpen(true);
                      }}
                        >
                          {it.name}
                        </div>
                        <div className="hint mono">
                          {t.buy.hint(money(it.sell), '·', unitProfit === null ? '—' : `${unitProfit >= 0 ? '+' : ''}${money(unitProfit)}`)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <input
                      className="in mono cell-in"
                      type="number"
                      min={0}
                      data-col="price"
                      data-row={row}
                      onKeyDown={(e) => colJump(e, 'price', row)}
                      value={r.price === 0 ? '' : r.price}
                      onChange={(e) => {
                        const price = Math.max(0, Number(e.target.value) || 0);
                        setRow(it.id, it.buy, { price });
                        // цена закупки сразу становится прайс-ценой предмета
                        dispatch({ type: 'updateItem', id: it.id, patch: { buy: price } });
                      }}
                    />
                  </td>
                  <td>
                    <input
                      className="in mono cell-in qty-in"
                      type="number"
                      min={0}
                      placeholder="0"
                      data-col="qty"
                      data-row={row}
                      onKeyDown={(e) => colJump(e, 'qty', row)}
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
                  <td className="mono num">
                    {margin === null ? (
                      <span className="muted">—</span>
                    ) : (
                      <span className={margin >= 0 ? 'accent' : 'bad'}>
                        ({margin >= 0 ? '+' : ''}
                        {money(margin)} / {pct(marginPct(r.price, it.sell, comm))})
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="total-hero">
          <span className="total-label">{t.buy.payTo}</span>
          <ClickNum raw={total}>
            <span className="total-num mono">{money(useCountUp(total))}</span>
          </ClickNum>
          <span className="total-cur">{cur !== '—' ? cur : ''}</span>
          {filled > 0 && <span className="hint">{t.buy.positions(filled)}</span>}
          <button className="btn btn-accent" disabled={total <= 0} onClick={() => void copyTotal()}>
            <Icon name="copy" size={16} /> {t.buy.copyTotal}
          </button>
        </div>
      </div>

      <div className="card">
        <button
          className="btn btn-accent wide-btn"
          disabled={filled === 0}
          onClick={recordBatch}
          title={t.buy.recordTitle}
        >
          <Icon name="save" size={15} /> {t.buy.record(filled)}
        </button>
        <div className="hint muted" style={{ marginTop: 8 }}>
          {t.buy.recordHint}
        </div>
      </div>

      {infoItem && (
        <ItemInfoModal
          item={infoItem}
          deals={deals}
          open={infoOpen}
          onClose={() => setInfoOpen(false)}
          onBuy={() => {
            const id = infoItem.id;
            setInfoOpen(false);
            go('buy', { buyItem: id });
          }}
          onSell={() => {
            const id = infoItem.id;
            setInfoOpen(false);
            go('sell', { sellItem: id });
          }}
        />
      )}

      <div className="stat-grid ops-strip">
        <div className="stat mini">
          <div className="stat-label">{t.buy.capitalNow}</div>
          <div className="stat-value small accent">{moneyCur(useCountUp(capital), cur)}</div>
        </div>
        <div className="stat mini">
          <div className="stat-label">{t.buy.invested}</div>
          <div className="stat-value small">{moneyCur(useCountUp(econ.invested), cur)}</div>
        </div>
        <div className="stat mini">
          <div className="stat-label">{t.buy.stockProfit}</div>
          <div className="stat-value small accent">
            {moneyCur(useCountUp(econ.profit), cur)}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">{t.buy.recentTitle}</div>
        {buys.length === 0 ? (
          <div className="empty">{t.buy.recentEmpty}</div>
        ) : (
          <>
            <div className="tbl-wrap scroll-y">
              <table className="tbl zebra">
                <thead>
                  <tr>
                    <th>{t.buy.thDate}</th>
                    <th>{t.buy.thItemCol}</th>
                    <th>{t.buy.thQtyCol}</th>
                    <th>{t.buy.thPriceCol}</th>
                    <th>{t.buy.thSumCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {buys.map((d) => (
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
                        {d.qty} {t.buy.pcs}
                      </td>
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
