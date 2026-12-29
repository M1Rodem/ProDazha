import { useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import './stock.css';
import { useApp } from '@/entities/app-state';
import { avgBuyPrice, lastStockInTs, stockEconomics } from '@/shared/lib/calc';
import { money, moneyCur, moneyDecimal } from '@/shared/lib/format';
import { useI18n } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { toast } from '@/shared/lib/toast';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';
import ClickNum from '@/shared/ui/ClickNum';
import MoneyInput from '@/shared/ui/MoneyInput';
import Tooltip from '@/shared/ui/Tooltip';
import ItemInfoModal from '@/features/items-manager/ui/ItemInfoModal';
import StockAdjustModal from '@/features/items-manager/ui/StockAdjustModal';
import Select from '@/shared/ui/Select';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import { STOCK_VIEW_KEY } from '@/shared/lib/storage-keys';
import type { NavFocus } from '@/shared/lib/nav';

interface Props {
  go(tab: string, focus?: NavFocus): void;
  /** подсветить предмет при переходе с другой вкладки (например, с Дашборда) */
  focusItem?: string;
  onFocused?(): void;
}

type StockFilter = 'all' | 'stocked' | 'hidden';

export default function StockPage({ go, focusItem, onFocused }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;
  // фильтр остатков: все предметы (включая скрытые) / только на складе / скрытые с остатком
  const [stockF, setStockF] = useState<StockFilter>('all');
  // поиск и сортировка (Склад — основной рабочий экран)
  const [nameF, setNameF] = useState('');
  const [sortF, setSortF] = useState<'default' | 'profit' | 'stock'>('default');
  // модалка предмета: кривые, средние, статистика
  const [infoId, setInfoId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoItem = infoId ? items.find((i) => i.id === infoId) ?? null : null;
  // корректировка остатка операцией
  const [adjust, setAdjust] = useState<{ id: string; mode: 'in' | 'out' } | null>(null);
  const adjustItem = adjust ? items.find((i) => i.id === adjust.id) ?? null : null;
  // массовые действия по выделенным позициям
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // вид склада: карточки / таблица (запоминается между запусками)
  const [view, setView] = useState<'cards' | 'table'>(() => {
    try {
      return localStorage.getItem(STOCK_VIEW_KEY) === 'table' ? 'table' : 'cards';
    } catch {
      return 'cards';
    }
  });
  function switchView(v: 'cards' | 'table'): void {
    setView(v);
    try {
      localStorage.setItem(STOCK_VIEW_KEY, v);
    } catch {
      // хранилище недоступно — вид живёт в сессии
    }
  }
  // карточка «Добавить предмет» должна быть ровно такого же размера, как обычные карточки
  const gridRef = useRef<HTMLDivElement>(null);
  const [addCardH, setAddCardH] = useState(0);

  const rows = useMemo(() => {
    const list = items
      .filter((it) => {
        if (stockF === 'stocked') return it.active && Math.max(0, it.stock) > 0;
        if (stockF === 'hidden') return !it.active && Math.max(0, it.stock) > 0;
        return true;
      })
      .filter((it) => !nameF || it.name.toLowerCase().includes(nameF.trim().toLowerCase()))
      .map((it) => {
        const stock = Math.max(0, it.stock);
        const avg = avgBuyPrice(deals, it.id) ?? it.buy;
        const invested = avg * stock;
        const netAll = it.sell * (1 - comm) * stock;
        const profit = netAll - invested;
        const margin = invested > 0 ? profit / invested : 0;
        const lastIn = lastStockInTs(deals, it.id);
        const days = lastIn !== null ? Math.floor((Date.now() - lastIn) / 86_400_000) : null;
        return { it, avg, stock, invested, netAll, profit, margin, days };
      });
    if (sortF === 'profit') return [...list].sort((a, b) => b.profit - a.profit);
    if (sortF === 'stock') return [...list].sort((a, b) => b.stock - a.stock);
    return list;
  }, [items, stockF, nameF, sortF, deals, comm]);

  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  // плавная накрутка ключевых сумм склада
  const profitAnim = useCountUp(econ.profit, 500);
  const investedAnim = useCountUp(econ.invested, 500);
  const stockedUnits = items.reduce((s, i) => s + Math.max(0, i.stock), 0);
  const activeCount = items.filter((i) => i.active).length;
  const stockedCount = items.filter((i) => i.active && i.stock > 0).length;

  // высота первой карточки → высота карточки «Добавить предмет» (1:1 с остальными)
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid || view !== 'cards' || rows.length === 0) return;
    const first = grid.querySelector<HTMLElement>('.stock-card:not(.stock-add-card)');
    if (!first) return;
    const apply = (): void => setAddCardH(first.offsetHeight);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(first);
    return () => ro.disconnect();
  }, [rows, view]);

  // переход с другой вкладки: скролл к карточке предмета и подсветка.
  // keep: класс не снимаем — снятие вернуло бы cardIn-анимацию и карточка мигнула бы заново
  useFocusScroll({
    focusKey: focusItem,
    onFocused,
    css: (id) => `.stock-card[data-id="${CSS.escape(id)}"]`,
    className: 'flash',
    keep: true,
  });

  function toggleSelected(id: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function setBulkActive(active: boolean): void {
    let n = 0;
    for (const id of selected) {
      const it = items.find((i) => i.id === id);
      if (!it || it.active === active) continue;
      dispatch({ type: 'updateItem', id, patch: { active } });
      n += 1;
    }
    if (n > 0) {
      toast(active ? t.stock.bulkEnabled(n) : t.stock.bulkDisabled(n));
      setSelected(new Set());
    }
  }

  function addItem(): void {
    go('settings', { addItem: true });
  }

  const bulkOpen = selectMode && selected.size > 0;
  // какие действия применимы к выделенным: скрыть можно только активные, вернуть — только скрытые
  const canHide = items.some((i) => selected.has(i.id) && i.active);
  const canRestore = items.some((i) => selected.has(i.id) && !i.active);

  return (
    <div className="page">
      {/* панель выбранных: выезжает из-под верхней шапки (Header) и держится под ней при прокрутке */}
      <div className={`stock-bulk-wrap ${bulkOpen ? 'open' : ''}`}>
        <div
          className="stock-bulk"
          aria-hidden={!bulkOpen}
          inert={!bulkOpen}
          aria-label={t.stock.selectedN(selected.size)}
        >
          <div className="stock-bulk-count">
            <span className="stock-bulk-check">
              <Icon name="check" size={13} />
            </span>
            <span className="stock-bulk-label">{t.stock.selectedLabel}:</span>
            <b className="stock-bulk-num">{selected.size}</b>
          </div>
          <div className="stock-bulk-actions">
            {canRestore && (
              <button className="btn stock-bulk-btn" onClick={() => setBulkActive(true)}>
                <Icon name="eye" size={15} /> {t.stock.bulkEnable}
              </button>
            )}
            {canHide && (
              <button className="btn stock-bulk-btn" onClick={() => setBulkActive(false)}>
                <Icon name="eyeOff" size={15} /> {t.stock.bulkDisable}
              </button>
            )}
            {(canRestore || canHide) && <span className="stock-bulk-sep" />}
            <button className="stock-bulk-clear" onClick={() => setSelected(new Set())}>
              <Icon name="close" size={14} /> {t.stock.clearSel}
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="head-controls stock-controls">
            <input
              className="in stock-search"
              placeholder={t.stock.searchPh}
              value={nameF}
              onChange={(e) => {
                setNameF(e.target.value);
                setSelected(new Set());
              }}
            />
            <div className="stock-sel">
              <Select
                value={sortF}
                options={[
                  { value: 'default', label: t.stock.sortDefault },
                  { value: 'profit', label: t.stock.sortProfit },
                  { value: 'stock', label: t.stock.sortStock },
                ]}
                onChange={(v) => {
                  setSortF(v as typeof sortF);
                  setSelected(new Set());
                }}
              />
            </div>
            <div className="stock-sel">
              <Select
                value={stockF}
                options={[
                  { value: 'all', label: t.stock.filterAll },
                  { value: 'stocked', label: t.stock.filterStocked },
                  { value: 'hidden', label: t.stock.filterHidden },
                ]}
                onChange={(v) => {
                  setStockF(v as StockFilter);
                  setSelected(new Set());
                }}
              />
            </div>
            <div className="seg stock-view-seg">
              <button
                type="button"
                className={`btn seg-btn ${view === 'cards' ? 'active' : ''}`}
                onClick={() => switchView('cards')}
              >
                {t.stock.viewCards}
              </button>
              <button
                type="button"
                className={`btn seg-btn ${view === 'table' ? 'active' : ''}`}
                onClick={() => switchView('table')}
              >
                {t.stock.viewTable}
              </button>
            </div>
            <button
              className={`btn stock-select-btn ${selectMode ? 'active' : ''}`}
              onClick={() => {
                setSelectMode((v) => !v);
                setSelected(new Set());
              }}
            >
              <Icon name="check" size={14} /> {selectMode ? t.stock.bulkExit : t.stock.bulkMode}
            </button>
          </div>
        </div>

        <div className="stock-summary">
          <div className={`stat stock-profit-hero ${econ.profit >= 0 ? '' : 'neg'}`}>
            <div className="stat-label with-icon">
              <Icon name="trend" size={13} /> {t.stock.expectedProfit}
            </div>
            <div className={`stat-value mono ${econ.profit >= 0 ? 'ok' : 'bad'}`}>
              {econ.profit >= 0 ? '+' : ''}
              {moneyCur(profitAnim, cur)}
            </div>
            <div className="stat-sub">{t.stock.expectedProfitSub}</div>
          </div>
          <div className="stat-grid kpi stock-mini-stats">
            <div className="stat mini">
              <div className="stat-label">{t.stock.positionsStocked}</div>
              <div className="stat-value small">
                {stockedCount} / {activeCount}
              </div>
            </div>
            <div className="stat mini">
              <div className="stat-label">{t.stock.totalUnits}</div>
              <div className="stat-value small">{stockedUnits}</div>
            </div>
            <div className="stat mini">
              <div className="stat-label">{t.stock.invested}</div>
              <div className="stat-value small">{moneyCur(investedAnim, cur)}</div>
            </div>
          </div>
        </div>
      </div>

      {view === 'table' && rows.length > 0 && (
        <div key={view} className="card stock-table-card stock-view-anim">
          <div className="tbl-wrap scroll-y">
            <table className="tbl zebra stock-tbl">
              <thead>
                <tr>
                  {selectMode && <th aria-label={t.stock.bulkMode} />}
                  <th>{t.stock.thItem}</th>
                  <th>{t.stock.thStock}</th>
                  <th className="num">{t.stock.thAvg}</th>
                  <th className="num">{t.stock.thSell}</th>
                  <th className="num">{t.stock.thInvested}</th>
                  <th className="num">{t.stock.thNet}</th>
                  <th className="num">{t.stock.thProfit}</th>
                  <th>{t.stock.thActions}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const age =
                    r.stock > 0 && r.days !== null ? (
                      <div className="hint muted stock-tbl-age">
                        {t.stock.inStockFor(r.days)}
                      </div>
                    ) : null;
                  return (
                    <tr
                      key={r.it.id}
                      data-id={r.it.id}
                      className={`${selected.has(r.it.id) ? 'selected' : ''} ${r.it.active ? '' : 'row-off'} ${selectMode ? 'row-selectable' : ''}`}
                      onClick={
                        selectMode
                          ? (e) => {
                              if ((e.target as HTMLElement).closest('input, button, label, a')) return;
                              toggleSelected(r.it.id);
                            }
                          : undefined
                      }
                    >
                      {selectMode && (
                        <td>
                          <input
                            type="checkbox"
                            className="act-check"
                            checked={selected.has(r.it.id)}
                            aria-label={r.it.name}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() => toggleSelected(r.it.id)}
                          />
                        </td>
                      )}
                      <td>
                        <div className="stock-tbl-item">
                          <ItemImg
                            auctionId={r.it.auctionId}
                            category={r.it.category}
                            name={r.it.name}
                            size={32}
                            iconData={r.it.iconData}
                          />
                          <div className="stock-tbl-text">
                            <span className="stock-tbl-name">
                              {r.it.name}
                              {!r.it.active && <i className="chip tone-warn">{t.stock.hiddenBadge}</i>}
                            </span>
                            {age}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="stock-count">
                          <b key={r.stock} className="mono stock-num">{r.stock}</b>
                          <span className="stock-count-unit">{t.stock.pcs}</span>
                          <span className="stock-adj-group">
                            <Tooltip title={t.stock.adjustIn} text={t.stock.tipAdjust}>
                              <button
                                className="icon-btn stock-adj"
                                title={t.stock.adjustIn}
                                aria-label={t.stock.adjustIn}
                                onClick={() => setAdjust({ id: r.it.id, mode: 'in' })}
                              >
                                <Icon name="plus" size={13} />
                              </button>
                            </Tooltip>
                            <Tooltip title={t.stock.adjustOut} text={t.stock.tipAdjust}>
                              <button
                                className="icon-btn stock-adj danger"
                                title={t.stock.adjustOut}
                                aria-label={t.stock.adjustOut}
                                disabled={r.stock <= 0}
                                onClick={() => setAdjust({ id: r.it.id, mode: 'out' })}
                              >
                                <Icon name="minus" size={13} />
                              </button>
                            </Tooltip>
                          </span>
                        </span>
                      </td>
                      <td className="num mono muted">{moneyDecimal(r.avg)}</td>
                      <td className="num">
                        <MoneyInput
                          className="cell-in stock-tbl-price"
                          value={r.it.sell}
                          onChange={(v) => dispatch({ type: 'updateItem', id: r.it.id, patch: { sell: v } })}
                          min={0}
                        />
                      </td>
                      <td className="num mono">{money(r.invested)}</td>
                      <td className="num mono">{money(r.netAll)}</td>
                      <td className={`num mono ${r.profit >= 0 ? 'ok' : 'bad'} stock-tbl-profit`}>
                        <ClickNum raw={r.profit}>
                          {r.profit >= 0 ? '+' : ''}
                          {money(r.profit)}
                        </ClickNum>
                      </td>
                      <td>
                        <div className="deal-actions">
                          <Tooltip title={t.stock.openInSell} text={t.stock.tipSell}>
                            <button
                              className="icon-btn"
                              title={t.stock.openInSell}
                              aria-label={t.stock.openInSell}
                              onClick={() => go('sell', { sellItem: r.it.id })}
                            >
                              <Icon name="sell" size={16} />
                            </button>
                          </Tooltip>
                          <Tooltip title={t.stock.addShortcut} text={t.stock.tipBuy}>
                            <button
                              className="icon-btn"
                              title={t.stock.addShortcut}
                              aria-label={t.stock.addShortcut}
                              onClick={() => go('buy', { buyItem: r.it.id })}
                            >
                              <Icon name="cart" size={16} />
                            </button>
                          </Tooltip>
                          <Tooltip title={t.stock.tipHistory} text={t.itemInfo.openTitle}>
                            <button
                              className="icon-btn"
                              title={t.itemInfo.openTitle}
                              aria-label={t.itemInfo.openTitle}
                              onClick={() => {
                                setInfoId(r.it.id);
                                setInfoOpen(true);
                              }}
                            >
                              <Icon name="trend" size={16} />
                            </button>
                          </Tooltip>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rows.length > 0 && (
                  <tr className="stock-tbl-add-row">
                    <td colSpan={selectMode ? 10 : 9}>
                      <button type="button" className="stock-tbl-add-btn" onClick={addItem}>
                        <Icon name="plus" size={15} /> {t.stock.addItem}
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'cards' && (
      <div key={view} className="price-grid big-cards stock-view-anim" ref={gridRef}>
        {rows.map((r) => (
          <div
            className={`card stock-card ${selected.has(r.it.id) ? 'selected' : ''} ${r.it.active ? '' : 'inactive'} ${selectMode ? 'selectable' : ''}`}
            key={r.it.id}
            data-id={r.it.id}
            onClick={
              selectMode
                ? (e) => {
                    if ((e.target as HTMLElement).closest('input, button, label, a, .click-copy')) return;
                    toggleSelected(r.it.id);
                  }
                : undefined
            }
          >
            <div className="pos-head">
              <span className="stock-img-wrap">
                <ItemImg
                  auctionId={r.it.auctionId}
                  category={r.it.category}
                  name={r.it.name}
                  size={48}
                  iconData={r.it.iconData}
                />
                {selectMode && (
                  <input
                    type="checkbox"
                    className="act-check stock-sel-check"
                    checked={selected.has(r.it.id)}
                    aria-label={r.it.name}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelected(r.it.id)}
                  />
                )}
              </span>
              <div className="pos-name">{r.it.name}</div>
              <Tooltip title={t.stock.openInSell} text={t.stock.tipSell}>
                <button
                  className="icon-btn stock-info-btn"
                  title={t.stock.openInSell}
                  aria-label={t.stock.openInSell}
                  onClick={() => go('sell', { sellItem: r.it.id })}
                >
                  <Icon name="sell" size={21} />
                </button>
              </Tooltip>
              <Tooltip title={t.stock.addShortcut} text={t.stock.tipBuy}>
                <button
                  className="icon-btn stock-info-btn"
                  title={t.stock.addShortcut}
                  aria-label={t.stock.addShortcut}
                  onClick={() => go('buy', { buyItem: r.it.id })}
                >
                  <Icon name="cart" size={21} />
                </button>
              </Tooltip>
              <Tooltip title={t.stock.tipHistory} text={t.itemInfo.openTitle}>
                <button
                  className="icon-btn stock-info-btn"
                  title={t.itemInfo.openTitle}
                  aria-label={t.itemInfo.openTitle}
                  onClick={() => {
                    setInfoId(r.it.id);
                    setInfoOpen(true);
                  }}
                >
                  <Icon name="trend" size={22} />
                </button>
              </Tooltip>
            </div>

            {!r.it.active && (
              <div className="stock-hidden-row">
                <span className="chip tone-warn">{t.stock.hiddenBadge}</span>
                <button
                  className="linkbtn"
                  onClick={() => dispatch({ type: 'updateItem', id: r.it.id, patch: { active: true } })}
                >
                  {t.stock.restore}
                </button>
              </div>
            )}

            <div className="stock-count-row">
              <span className="stock-count">
                <span className="stock-count-label">{t.stock.stockLabel}</span>
                <b key={r.stock} className="mono stock-num">{r.stock}</b>
                <span className="stock-count-unit">{t.stock.pcs}</span>
                <span className="stock-adj-group">
                  <Tooltip title={t.stock.adjustIn} text={t.stock.tipAdjust}>
                    <button
                      className="icon-btn stock-adj"
                      title={t.stock.adjustIn}
                      aria-label={t.stock.adjustIn}
                      onClick={() => setAdjust({ id: r.it.id, mode: 'in' })}
                    >
                      <Icon name="plus" size={13} />
                    </button>
                  </Tooltip>
                  <Tooltip title={t.stock.adjustOut} text={t.stock.tipAdjust}>
                    <button
                      className="icon-btn stock-adj danger"
                      title={t.stock.adjustOut}
                      aria-label={t.stock.adjustOut}
                      disabled={r.stock <= 0}
                      onClick={() => setAdjust({ id: r.it.id, mode: 'out' })}
                    >
                      <Icon name="minus" size={13} />
                    </button>
                  </Tooltip>
                </span>
              </span>
              <span className="stock-slash" aria-hidden="true">/</span>
              <span className="stock-avg">
                <span className="stock-avg-label">{t.stock.avgPrice}</span>
                <ClickNum raw={r.avg}>
                  <b className="mono">{moneyDecimal(r.avg)}</b>
                </ClickNum>
              </span>
            </div>
            {r.stock > 0 && r.days !== null && (
              <Tooltip title={t.stock.inStockFor(r.days)} text={t.stock.tipDays}>
                <div className="hint stock-days">{t.stock.inStockFor(r.days)}</div>
              </Tooltip>
            )}

            <div className="pos-inputs">
              <label className="pos-fld row">
                <span className="pos-fld-label">{t.stock.sellPerUnit}</span>
                <MoneyInput
                  value={r.it.sell}
                  onChange={(v) => dispatch({ type: 'updateItem', id: r.it.id, patch: { sell: v } })}
                  min={0}
                />
              </label>
            </div>

            <div className="stock-econ">
              <div className="econ-col econ-left">
                <span className="econ-label muted">{t.stock.investedAll} <ClickNum raw={r.invested}>{money(r.invested)}</ClickNum></span>
              </div>
              <span className="econ-sep" aria-hidden="true">|</span>
              <div className="econ-col econ-right">
                <span className="econ-label muted">{t.stock.netAll} <ClickNum raw={r.netAll}>{money(r.netAll)}</ClickNum></span>
              </div>
            </div>

            <div className={`stock-profit ${r.profit < 0 ? 'neg' : ''}`}>
            <Tooltip title={t.stock.expectedProfitRow} text={t.stock.tipProfit}>
              <span className="stock-profit-label">{t.stock.expectedProfitRow}</span>
            </Tooltip>
              <ClickNum raw={r.profit}>
                <b className={`mono ${r.profit < 0 ? 'bad' : ''}`}>
                  {r.profit >= 0 ? '+' : ''}
                  {money(r.profit)}
                  {cur !== '—' ? ` ${cur}` : ''}
                </b>
              </ClickNum>
            </div>
          </div>
        ))}

        {rows.length > 0 && (
          <div
            className="card stock-card stock-add-card"
            style={addCardH ? { minHeight: addCardH } : undefined}
          >
            <div className="stock-add-ghost" aria-hidden="true">
              <div className="sag-head">
                <span className="sag-img" />
                <span className="sag-name" />
                <span className="sag-act" />
                <span className="sag-act" />
                <span className="sag-act" />
              </div>
              <div className="sag-sub" />
              <div className="sag-input" />
              <div className="sag-econ">
                <span />
                <span />
              </div>
              <div className="sag-profit" />
            </div>
            <button type="button" className="btn btn-accent stock-add-btn" onClick={addItem}>
              <Icon name="plus" size={16} /> {t.stock.addItem}
            </button>
          </div>
        )}
      </div>
      )}

      {items.length === 0 && (
        <div className="card">
          <div className="empty-state">
            <Icon name="warehouse" size={36} />
            <div className="empty-state-title">{t.stock.emptyTitle}</div>
            <div className="muted">{t.stock.emptyText}</div>
            <button className="btn btn-accent" onClick={addItem}>
              <Icon name="plus" size={15} /> {t.stock.addItem}
            </button>
          </div>
        </div>
      )}

      {items.length > 0 && rows.length === 0 && (
        <div className="card empty">{t.stock.noMatch}</div>
      )}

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

      {adjust && adjustItem && (
        <StockAdjustModal
          itemId={adjustItem.id}
          itemName={adjustItem.name}
          current={adjustItem.stock}
          mode={adjust.mode}
          onClose={() => setAdjust(null)}
        />
      )}
    </div>
  );
}
