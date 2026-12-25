import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import './buy.css';
import { useApp } from '@/entities/app-state';
import { capitalOf, stockEconomics, marginPct } from '@/shared/lib/calc';
import { money, moneyCur, dt, pct, uid } from '@/shared/lib/format';
import { parseDealText } from '@/shared/lib/parseDealText';
import { armUndo } from '@/shared/lib/undo';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { toast } from '@/shared/lib/toast';
import { useCountUp } from '@/shared/lib/useCountUp';
import { useI18n } from '@/shared/i18n';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';
import ClickNum from '@/shared/ui/ClickNum';
import MoneyInput from '@/shared/ui/MoneyInput';
import Select from '@/shared/ui/Select';
import ItemInfoModal from '@/features/items-manager/ui/ItemInfoModal';
import InlineAddItem from '@/features/items-manager/ui/InlineAddItem';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import type { NavFocus } from '@/shared/lib/nav';
import type { Deal } from '@/entities/deal/model/types';

const QTY_PRESETS = [1, 5, 10, 25];

type SortKey = 'default' | 'margin' | 'name' | 'stock';

export default function BuyPage({ go, focusItem, onFocused }: { go(tab: string, focus?: NavFocus): void; focusItem?: string; onFocused?(): void }): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings, draft } = state;
  const cur = settings.currency;
  const comm = settings.commission;
  const buyRows = draft.buyRows;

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

  // поиск, сортировка и выделение строк
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('default');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPrice, setBulkPrice] = useState(0);

  const rowFor = (id: string, fallback: number) => buyRows[id] ?? { price: fallback, qty: 0 };

  function setPrice(id: string, price: number): void {
    dispatch({ type: 'setBuyRow', id, patch: { price } });
    // зафиксированная цена закупки сразу становится прайс-ценой предмета
    dispatch({ type: 'updateItem', id, patch: { buy: price } });
  }

  function setQty(id: string, qty: number): void {
    dispatch({ type: 'setBuyRow', id, patch: { qty } });
  }

  /** Разбор вставленного из чата текста продавца: «Огромный подарок 12к x3» */
  function applyPastedText(text: string): void {
    const res = parseDealText(
      text,
      items.map((i) => ({ id: i.id, name: i.name })),
    );
    if (res.rows.length === 0) {
      toast(t.buy.pasteNone);
      return;
    }
    for (const row of res.rows) {
      dispatch({ type: 'setBuyRow', id: row.itemId, patch: { price: row.price, qty: row.qty } });
      dispatch({ type: 'updateItem', id: row.itemId, patch: { buy: row.price } });
    }
    toast(
      res.unmatched.length > 0
        ? t.buy.pastePartial(res.rows.length, res.unmatched.join(', '))
        : t.buy.pasteDone(res.rows.length),
      6000,
    );
  }

  const pasteRef = useRef(applyPastedText);
  useEffect(() => {
    pasteRef.current = applyPastedText;
  });

  // Ctrl+V в любом месте экрана (вне полей ввода) — разобрать текст сделки
  useEffect(() => {
    const onPaste = (e: ClipboardEvent): void => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const text = e.clipboardData?.getData('text') ?? '';
      if (!text.trim()) return;
      e.preventDefault();
      pasteRef.current(text);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  /** переход по ячейкам: Enter — вниз по столбцу, Tab — вправо/вниз построчно */
  function focusCell(col: 'price' | 'qty', row: number): void {
    window.setTimeout(() => {
      const el = document.querySelector<HTMLInputElement>(
        `[data-col="${col}"][data-row="${row}"]`,
      );
      if (el) {
        el.focus();
        el.select();
      }
    }, 0);
  }

  const capital = capitalOf(state);
  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const buys = useMemo(() => deals.filter((d) => d.kind === 'buy'), [deals]);

  const rowsAll = useMemo(() => {
    return items
      .filter((it) => it.active)
      .map((it) => {
        const r = rowFor(it.id, it.buy);
        const sum = r.qty * r.price;
        const unitProfit = it.sell > 0 ? it.sell * (1 - comm) - r.price : null;
        const margin = it.sell > 0 && r.price > 0 ? it.sell * (1 - comm) - r.price : null;
        const marginRatio = it.sell > 0 && r.price > 0 ? marginPct(r.price, it.sell, comm) : -Infinity;
        return { it, r, sum, unitProfit, margin, marginRatio };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, comm, buyRows]);

  const rowsData = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rowsAll.filter((x) => !needle || x.it.name.toLowerCase().includes(needle));
    if (sort === 'margin') return [...list].sort((a, b) => b.marginRatio - a.marginRatio);
    if (sort === 'name') return [...list].sort((a, b) => a.it.name.localeCompare(b.it.name));
    if (sort === 'stock') return [...list].sort((a, b) => b.it.stock - a.it.stock);
    return list;
  }, [rowsAll, q, sort]);

  const total = rowsAll.reduce((s, x) => s + x.sum, 0);
  const filledRows = rowsAll.filter((x) => x.r.qty > 0 && x.r.price > 0);
  const filled = filledRows.length;

  async function copyTotal(): Promise<void> {
    try {
      await writeText(String(Math.round(total)));
      toast(t.toasts.copiedTotal);
    } catch {
      toast(t.toasts.copyFail);
    }
  }

  function clearQty(): void {
    dispatch({ type: 'clearBuyQty' });
  }

  function toggleSelected(id: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll(): void {
    setSelected((prev) => {
      const allIds = rowsData.map((x) => x.it.id);
      const allOn = allIds.length > 0 && allIds.every((id) => prev.has(id));
      return allOn ? new Set<string>() : new Set(allIds);
    });
  }

  function applyBulkPrice(): void {
    if (bulkPrice <= 0) return;
    let n = 0;
    for (const id of selected) {
      if (!items.some((i) => i.id === id)) continue;
      setPrice(id, bulkPrice);
      n += 1;
    }
    if (n > 0) toast(t.buy.bulkApplied(n));
  }

  function recordBatch(): void {
    if (filledRows.length === 0) return;
    const now = Date.now();
    const created: { id: string; itemId: string; qty: number; prevStock: number; prevBuy: number }[] = [];
    for (const { it, r } of filledRows) {
      const id = uid();
      const deal: Deal = {
        id,
        ts: now,
        kind: 'buy',
        channel: 'direct',
        itemId: it.id,
        itemName: it.name,
        qty: r.qty,
        price: r.price,
        paid: r.qty * r.price,
        got: 0,
        profit: 0,
      };
      created.push({ id, itemId: it.id, qty: r.qty, prevStock: it.stock, prevBuy: it.buy });
      dispatch({ type: 'addDeal', deal });
      dispatch({ type: 'updateItem', id: it.id, patch: { stock: it.stock + r.qty, buy: r.price } });
    }
    dispatch({ type: 'clearBuyQty' });
    const undo = (): void => {
      for (const c of created) {
        dispatch({ type: 'removeDeal', id: c.id });
        dispatch({ type: 'updateItem', id: c.itemId, patch: { stock: c.prevStock, buy: c.prevBuy } });
      }
      toast(t.buy.undone);
    };
    toast(t.buy.recorded(created.length), 5200, {
      label: t.journal.undo,
      run: undo,
    });
    armUndo(t.toasts.undoBuy, undo);
  }

  // Ctrl+Enter — записать закупку, не уходя с экрана
  useEffect(() => {
    const onSubmit = (): void => {
      if (filledRows.length > 0) recordBatch();
    };
    window.addEventListener('app-submit', onSubmit);
    return () => window.removeEventListener('app-submit', onSubmit);
  });

  const allSelected =
    rowsData.length > 0 && rowsData.every((x) => selected.has(x.it.id));

  return (
    <div className="page buy-page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">{t.buy.title}</div>
          <div className="head-controls buy-controls">
            <input
              className="in buy-search"
              placeholder={t.buy.searchPh}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Select
              value={sort}
              options={[
                { value: 'default', label: t.buy.sortDefault },
                { value: 'margin', label: t.buy.sortMargin },
                { value: 'name', label: t.buy.sortName },
                { value: 'stock', label: t.buy.sortStock },
              ]}
              onChange={(v) => setSort(v as SortKey)}
            />
            <button className="btn" onClick={clearQty}>
              <Icon name="trash" size={14} /> {t.buy.resetQty}
            </button>
          </div>
        </div>

        <div className="buy-toolbar">
          <InlineAddItem />
          <span className="hint muted">{t.buy.enterHint}</span>
          <span className="hint muted">{t.buy.pasteHint}</span>
        </div>

        {selected.size > 0 && (
          <div className="buy-bulk">
            <span className="hint">{t.buy.selectedN(selected.size)}</span>
            <MoneyInput
              value={bulkPrice}
              onChange={setBulkPrice}
              commitOn="live"
              className="bulk-price-in"
              placeholder={t.buy.bulkPricePh}
              min={0}
            />
            <button className="btn btn-accent" disabled={bulkPrice <= 0} onClick={applyBulkPrice}>
              {t.buy.bulkApply}
            </button>
            <button className="linkbtn" onClick={() => setSelected(new Set())}>
              {t.buy.clearSel}
            </button>
          </div>
        )}

        <div className="tbl-wrap">
          <table className="tbl zebra buy-tbl">
            <thead>
              <tr>
                <th className="th-check">
                  <input
                    type="checkbox"
                    className="act-check"
                    checked={allSelected}
                    onChange={toggleAll}
                    title={t.buy.selectAll}
                  />
                </th>
                <th>{t.buy.thItem}</th>
                <th>{t.buy.thPrice}</th>
                <th>{t.buy.thQty}</th>
                <th>{t.buy.thSum}</th>
                <th>{t.buy.thMargin}</th>
              </tr>
            </thead>
            <tbody>
              {rowsData.map(({ it, r, sum, unitProfit, margin }, row) => (
                <tr key={it.id} data-item-id={it.id} className={selected.has(it.id) ? 'row-selected' : ''}>
                  <td className="td-check">
                    <input
                      type="checkbox"
                      className="act-check"
                      checked={selected.has(it.id)}
                      onChange={() => toggleSelected(it.id)}
                    />
                  </td>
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
                    <MoneyInput
                      className="cell-in"
                      value={r.price}
                      onChange={(price) => setPrice(it.id, price)}
                      min={0}
                      dataCol="price"
                      dataRow={row}
                      onEnter={() => {
                        if (row < rowsData.length - 1) focusCell('price', row + 1);
                      }}
                      onTab={(shift) => {
                        if (shift) {
                          if (row > 0) focusCell('price', row - 1);
                        } else focusCell('qty', row);
                      }}
                    />
                  </td>
                  <td>
                    <div className="qty-cell">
                      <MoneyInput
                        className="cell-in qty-in"
                        value={r.qty}
                        onChange={(qty) => setQty(it.id, qty)}
                        min={0}
                        max={999999}
                        placeholder="0"
                        dataCol="qty"
                        dataRow={row}
                        onEnter={() => {
                          if (row < rowsData.length - 1) focusCell('qty', row + 1);
                        }}
                        onTab={(shift) => {
                          if (shift) focusCell('price', row);
                          else if (row < rowsData.length - 1) focusCell('price', row + 1);
                        }}
                      />
                      <div className="qpresets">
                        {QTY_PRESETS.map((n) => (
                          <button
                            key={n}
                            className={`btn chip-btn qchip ${r.qty === n ? 'active' : ''}`}
                            onClick={() => setQty(it.id, n)}
                            title={t.buy.presetTitle(n)}
                          >
                            ×{n}
                          </button>
                        ))}
                      </div>
                    </div>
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
        {rowsData.length === 0 && (
          <div className="empty">{q ? t.buy.noMatch : t.buy.empty}</div>
        )}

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
        )}
      </div>
    </div>
  );
}
