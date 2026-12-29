import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import './buy.css';
import { useApp } from '@/entities/app-state';
import { lastStockInTs, marginPct } from '@/shared/lib/calc';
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
import Tooltip from '@/shared/ui/Tooltip';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import type { NavFocus } from '@/shared/lib/nav';
import type { Deal } from '@/entities/deal/model/types';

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

  const rowFor = (id: string, fallback: number) => buyRows[id] ?? { price: fallback, qty: 0 };

  function setPrice(id: string, price: number): void {
    // цена попадает в прайс только при записи закупки (не при простом вводе)
    dispatch({ type: 'setBuyRow', id, patch: { price } });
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
        const lastIn = lastStockInTs(deals, it.id);
        const age = lastIn !== null ? Math.floor((Date.now() - lastIn) / 86_400_000) : null;
        return { it, r, sum, unitProfit, margin, marginRatio, age };
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, comm, buyRows, deals]);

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

  const submittingRef = useRef(false);

  function recordBatch(): void {
    if (submittingRef.current) return;
    if (filledRows.length === 0) return;
    submittingRef.current = true;
    window.setTimeout(() => {
      submittingRef.current = false;
    }, 400);
    const now = Date.now();
    const created: { id: string; itemId: string; qty: number; prevStock: number; prevBuy: number; deal: Deal; price: number }[] = [];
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
        stockDelta: r.qty,
      };
      created.push({ id, itemId: it.id, qty: r.qty, prevStock: it.stock, prevBuy: it.buy, deal, price: r.price });
      dispatch({ type: 'addDeal', deal });
      dispatch({ type: 'updateItem', id: it.id, patch: { stock: it.stock + r.qty, buy: r.price } });
    }
    dispatch({ type: 'clearBuyQty' });
    const undo = (): void => {
      for (const c of created) {
        // removeDeal сам откатывает остаток по stockDelta
        dispatch({ type: 'removeDeal', id: c.id });
        dispatch({ type: 'updateItem', id: c.itemId, patch: { buy: c.prevBuy } });
      }
    };
    const redo = (): void => {
      for (const c of created) {
        dispatch({ type: 'addDeal', deal: c.deal });
        dispatch({ type: 'updateItem', id: c.itemId, patch: { stock: c.prevStock + c.qty, buy: c.price } });
      }
    };
    const undoThis = armUndo(t.toasts.undoBuy, undo, redo);
    toast(t.buy.recorded(created.length), 5200, {
      label: t.toasts.undoAction,
      run: undoThis,
    });
  }

  // Ctrl+Enter — записать закупку, не уходя с экрана
  const submitRef = useRef<() => void>(() => {});
  submitRef.current = () => {
    if (filledRows.length > 0) recordBatch();
  };
  useEffect(() => {
    const onSubmit = (): void => submitRef.current();
    window.addEventListener('app-submit', onSubmit);
    return () => window.removeEventListener('app-submit', onSubmit);
  }, []);

  return (
    <div className="page buy-page">
      <div className="card buy-card">
        <div className="card-head">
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
            <button className="btn buy-reset-btn" onClick={clearQty} title={t.buy.resetQty}>
              <Icon name="trash" size={14} /> {t.buy.resetQty}
            </button>
          </div>
        </div>

        <div className="tbl-wrap buy-tbl-wrap">
          <table className="tbl buy-tbl">
            <thead>
              <tr>
                  <th>{t.buy.thItem}</th>
                  <th>{t.buy.thPrice}</th>
                  <th>{t.buy.thQty}</th>
                  <th className="num">{t.buy.thSum}</th>
                  <th className="num">
                    <Tooltip title={t.buy.thMargin} text={t.buy.tipMargin}>
                      <span>{t.buy.thMargin}</span>
                    </Tooltip>
                  </th>
              </tr>
            </thead>
            <tbody>
              {rowsData.map(({ it, r, sum, margin, age }, row) => (
                <tr key={it.id} data-item-id={it.id}>
                  <td>
                    <div className="item-cell">
                      <ItemImg
                        auctionId={it.auctionId}
                        category={it.category}
                        name={it.name}
                        size={34}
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
                        {it.stock > 0 && age !== null && (
                          <div className="hint muted buy-age" title={t.stock.tipDays}>
                            {t.stock.inStockFor(age)}
                          </div>
                        )}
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
                  </td>
                  <td className="num">
                    <ClickNum raw={sum}>{money(sum)}</ClickNum>
                  </td>
                  <td className="num">
                    {margin === null ? (
                      <span className="muted">—</span>
                    ) : (
                      <span className={margin >= 0 ? 'ok' : 'bad'}>
                        {margin >= 0 ? '+' : ''}
                        {money(margin)} / {pct(marginPct(r.price, it.sell, comm))}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {rowsData.length > 0 && (
                <tr className="buy-add-row">
                  <td colSpan={5}>
                    <button
                      type="button"
                      className="buy-add-btn"
                      onClick={() => go('settings', { addItem: true })}
                    >
                      <Icon name="plus" size={15} /> {t.buy.addItem}
                    </button>
                  </td>
                </tr>
              )}
              {rowsAll.length === 0 && (
                <tr className="buy-empty-row">
                  <td colSpan={5}>
                    <div className="buy-empty">
                      <Icon name="cart" size={30} />
                      <div className="buy-empty-title">
                        {items.length > 0 ? t.buy.emptyHidden : t.buy.empty}
                      </div>
                      <div className="hint">{t.buy.emptyHint}</div>
                      <button
                        type="button"
                        className="btn btn-accent"
                        onClick={() => go('settings', { addItem: true })}
                      >
                        <Icon name="plus" size={15} /> {t.buy.addItem}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              {rowsAll.length > 0 && rowsData.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty">{t.buy.noMatch}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="buy-footer ray">
          <div className="buy-total">
            <Tooltip title={t.buy.payTo} text={t.buy.tipTotal}>
              <span className="total-label">{t.buy.payTo}</span>
            </Tooltip>
            <ClickNum raw={total}>
              <span key={Math.round(total)} className="total-num">{money(useCountUp(total))}</span>
            </ClickNum>
            <span className="total-cur">{cur !== '—' ? cur : ''}</span>
            {filled > 0 && <span className="hint">{t.buy.positions(filled)}</span>}
          </div>
          <div className="buy-actions">
            <button className="btn" disabled={total <= 0} onClick={() => void copyTotal()}>
              <Icon name="copy" size={15} /> {t.buy.copyTotal}
            </button>
            <Tooltip title={t.buy.record(filled)} text={t.buy.tipRecord}>
              <button
                className="btn btn-accent"
                disabled={filled === 0}
                onClick={recordBatch}
                title={t.buy.recordTitle}
              >
                <Icon name="save" size={15} /> {t.buy.record(filled)}
              </button>
            </Tooltip>
          </div>
        </div>
        <div className="hint muted buy-footer-hint">{t.buy.recordHint}</div>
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

      <div className="card">
        <div className="card-head">
          <div className="card-title">{t.buy.recentTitle}</div>
          <button className="btn" onClick={() => go('journal')}>
            <Icon name="book" size={14} /> {t.common.openInJournal}
          </button>
        </div>
        {buys.length === 0 ? (
          <div className="empty">{t.buy.recentEmpty}</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl zebra">
              <thead>
                <tr>
                  <th>{t.buy.thDate}</th>
                  <th>{t.buy.thItemCol}</th>
                  <th className="num">{t.buy.thQtyCol}</th>
                  <th className="num">{t.buy.thPriceCol}</th>
                  <th className="num">{t.buy.thSumCol}</th>
                </tr>
              </thead>
              <tbody>
                {buys.slice(0, 3).map((d) => (
                  <tr
                    key={d.id}
                    data-deal-id={d.id}
                    className="row-link"
                    title={t.common.openInJournal}
                    onClick={() => go('journal', { deal: d.id })}
                  >
                    <td className="muted">{dt(d.ts)}</td>
                    <td>{d.itemName}</td>
                    <td className="num">
                      {d.qty} {t.buy.pcs}
                    </td>
                    <td className="num">{moneyCur(d.price, cur)}</td>
                    <td className="num">{moneyCur(d.paid, cur)}</td>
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
