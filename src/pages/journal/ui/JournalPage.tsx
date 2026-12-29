import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import './journal.css';
import { invoke } from '@tauri-apps/api/core';
import { useApp } from '@/entities/app-state';
import { useI18n, getLang } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { moneyCur, dt, uid } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { backupNow } from '@/shared/lib/backups';
import { JOURNAL_CHART_KEY, JOURNAL_FILTERS_KEY } from '@/shared/lib/storage-keys';
import { armUndo } from '@/shared/lib/undo';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import { consumeJournalExport } from '@/shared/lib/journalExport';
import LineChart from '@/shared/ui/charts/LineChart';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import Select from '@/shared/ui/Select';
import PeriodFilter, { periodStart, type Period } from '@/shared/ui/PeriodFilter';
import { Icon } from '@/shared/ui/Icon';
import Tooltip from '@/shared/ui/Tooltip';
import DealEditModal from '@/features/journal/ui/DealEditModal';
import type { Deal } from '@/entities/deal/model/types';

/** ключ дня для группировки/фильтра: дд.мм.гггг */
function dayKeyOf(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** ts начала дня — для сортировки дней по времени, а не по строке */
function dayStartOf(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

type TypeFilter = 'all' | 'buy' | 'sell' | 'other' | 'inventory';
type ChannelFilter = 'all' | 'auction' | 'direct';

interface Filters {
  typeF: TypeFilter;
  channelF: ChannelFilter;
  itemF: string;
  dayF: string;
}

const DEFAULT_FILTERS: Filters = { typeF: 'all', channelF: 'all', itemF: '', dayF: '' };

function loadFilters(): Filters {
  try {
    const raw = localStorage.getItem(JOURNAL_FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const p = JSON.parse(raw) as Partial<Filters>;
    const types: TypeFilter[] = ['all', 'buy', 'sell', 'other', 'inventory'];
    const channels: ChannelFilter[] = ['all', 'auction', 'direct'];
    return {
      typeF: p.typeF && types.includes(p.typeF) ? p.typeF : 'all',
      channelF: p.channelF && channels.includes(p.channelF) ? p.channelF : 'all',
      itemF: typeof p.itemF === 'string' ? p.itemF : '',
      dayF: typeof p.dayF === 'string' ? p.dayF : '',
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

interface Props {
  /** подсветить операцию при переходе с другой вкладки (Дашборд, Скупка, Продажа) */
  focusDeal?: string;
  onFocused?(): void;
}

export default function JournalPage({ focusDeal, onFocused }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { deals, settings } = state;
  const cur = settings.currency;
  const [clearOpen, setClearOpen] = useState(false);
  // период кривой профита
  const [period, setPeriod] = useState<Period>('all');
  // график профита: состояние (свёрнут/раскрыт) сохраняется между вкладками и перезапусками
  const chartSwitched = useRef(false);
  const [chartOpen, setChartOpen] = useState(() => {
    try {
      return localStorage.getItem(JOURNAL_CHART_KEY) !== '0';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_CHART_KEY, chartOpen ? '1' : '0');
    } catch {
      /* хранилище недоступно — состояние живёт до перезапуска */
    }
  }, [chartOpen]);
  // фильтры журнала (запоминаются между запусками)
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const { typeF, channelF, itemF, dayF } = filters;
  // длинный журнал не рендерим целиком: первые 200 строк + «Показать все»
  const [visibleLimit, setVisibleLimit] = useState(200);
  useEffect(() => {
    setVisibleLimit(200);
  }, [typeF, channelF, itemF, dayF]);
  const [editDeal, setEditDeal] = useState<Deal | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_FILTERS_KEY, JSON.stringify(filters));
    } catch {
      // хранилище недоступно — фильтры живут только в сессии
    }
  }, [filters]);

  function patchF(patch: Partial<Filters>): void {
    setFilters((f) => ({ ...f, ...patch }));
  }

  const todayKey = dayKeyOf(Date.now());
  const yesterdayKey = dayKeyOf(Date.now() - 86_400_000);

  const sells = useMemo(() => deals.filter((d) => d.kind === 'sell'), [deals]);
  const buys = useMemo(() => deals.filter((d) => d.kind === 'buy'), [deals]);
  const total = useMemo(() => sells.reduce((s, d) => s + d.profit, 0), [sells]);
  // комиссия сделки = цена×кол-во − чистыми (факт, по каждому каналу своя ставка)
  const commissionTotal = sells.reduce((s, d) => s + (d.price * d.qty - d.got), 0);
  // ключевые суммы сводки журнала плавно накручиваются
  const totalAnim = useCountUp(total, 450);
  const commissionAnim = useCountUp(commissionTotal, 450);
  // расшифровка остальных операций: корректировки остатка и поправки капитала
  const invCount = deals.filter((d) => d.kind === 'inventory').length;
  const otherCount = deals.filter((d) => d.kind === 'other').length;

  // подытоги по дням: только продажи — поправки и корректировки не прибыль
  const dayStats = useMemo(() => {
    const m = new Map<string, { ts: number; ops: number; profit: number }>();
    for (const d of deals) {
      if (d.kind !== 'sell') continue;
      const k = dayKeyOf(d.ts);
      const e = m.get(k) ?? { ts: dayStartOf(d.ts), ops: 0, profit: 0 };
      e.ops += 1;
      e.profit += d.profit;
      m.set(k, e);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].ts - a[1].ts);
  }, [deals]);

  // итог текущего месяца — быстрый ответ «как идёт месяц»
  const monthStats = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let profit = 0;
    let ops = 0;
    for (const d of deals) {
      if (d.kind !== 'sell' || d.ts < start) continue;
      profit += d.profit;
      ops += 1;
    }
    return { profit, ops };
  }, [deals]);

  // фильтрация: тип → канал → предмет → день
  const filtered = useMemo(
    () =>
      deals.filter(
        (d) =>
          (typeF === 'all' || d.kind === typeF) &&
          (channelF === 'all' ||
            d.kind === 'buy' ||
            d.kind === 'other' ||
            d.kind === 'inventory' ||
            (d.kind === 'sell' && (d.channel ?? 'auction') === channelF)) &&
          (!itemF || d.itemName === itemF) &&
          (!dayF || dayKeyOf(d.ts) === dayF),
      ),
    [deals, typeF, channelF, itemF, dayF],
  );

  const itemNames = useMemo(
    () => Array.from(new Set(deals.filter((d) => d.kind !== 'other').map((d) => d.itemName))),
    [deals],
  );
  const days = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of deals) {
      if (typeF !== 'all' && d.kind !== typeF) continue;
      if (itemF && d.itemName !== itemF) continue;
      m.set(dayKeyOf(d.ts), dayStartOf(d.ts));
    }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  }, [deals, typeF, itemF]);

  const cumPoints = useMemo(() => {
    const startTs = periodStart(period);
    let acc = 0;
    const older = [...deals].reverse().filter((d) => d.kind === 'sell');
    // база: профит до начала периода («Всё время» → база = старт, без двойного счёта)
    if (startTs !== null) {
      for (const d of older) if (d.ts < startTs) acc += d.profit;
    }
    const pts: Array<{ value: number; label: string; sub?: string; ts?: number }> = [
      { value: acc, label: t.dashboard.pointStart, ts: startTs ?? 0 },
    ];
    for (const d of older) {
      if (startTs !== null && d.ts < startTs) continue;
      acc += d.profit;
      pts.push({
        value: acc,
        label: t.journal.dealSell,
        sub: t.dashboard.pointSub(d.itemName, d.qty, dt(d.ts)),
        ts: d.ts,
      });
    }
    return pts;
  }, [deals, t, period]);

  // переход с другой вкладки: скролл к строке операции и подсветка
  useFocusScroll({
    focusKey: focusDeal,
    onFocused,
    css: (id) => `.journal-tbl tr[data-deal-id="${CSS.escape(id)}"]`,
    className: 'flash-row',
  });

  // экспорт журнала в CSV (сохранить как файл)
  async function exportCsv(): Promise<void> {
    try {
      const path = await invoke<string | null>('export_csv_dialog', { lang: getLang() });
      if (!path) return;
      const head = [
        t.journal.csvDate,
        t.journal.csvType,
        t.journal.csvChannel,
        t.journal.csvItem,
        t.journal.csvQty,
        t.journal.csvPrice,
        t.journal.csvPaid,
        t.journal.csvGot,
        t.journal.csvCommission,
        t.journal.csvProfit,
        t.journal.csvNote,
      ];
      // числа в CSV — с точностью до 2 знаков (без float-хвостов)
      const rnd = (n: number): string => String(Math.round(n * 100) / 100);
      const rows = filtered.map((d) => [
        dt(d.ts),
        d.kind === 'buy'
          ? t.journal.dealBuy
          : d.kind === 'other'
            ? t.journal.other
            : d.kind === 'inventory'
              ? t.journal.inventory
              : t.journal.dealSell,
        d.kind === 'sell' ? (d.channel === 'direct' ? t.journal.cDirect : t.journal.cAuction) : '—',
        d.kind === 'other' ? t.journal.otherName : d.kind === 'inventory' ? t.journal.inventoryName : d.itemName,
        d.qty !== 0 ? String(d.qty) : '—',
        d.price > 0 ? rnd(d.price) : '—',
        rnd(d.paid),
        rnd(d.got),
        d.kind === 'sell' ? rnd(d.price * d.qty - d.got) : '0',
        d.kind === 'sell' ? rnd(d.profit) : '0',
        d.note ?? '',
      ]);
      const csv =
        '\uFEFF' +
        [head, ...rows].map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(';')).join('\r\n');
      await invoke('config_save_file', { path, content: csv });
      toast(t.journal.exported(filtered.length));
    } catch (e) {
      toast(t.journal.exportFail(String(e)));
    }
  }

  // экспорт по запросу из палитры команд (Ctrl+K): событие или отложенный флаг
  const exportRef = useRef<() => void>(() => {});
  exportRef.current = () => {
    void exportCsv();
  };
  useEffect(() => {
    const onExport = (): void => {
      if (consumeJournalExport()) exportRef.current();
    };
    window.addEventListener('journal-export', onExport);
    if (consumeJournalExport()) exportRef.current();
    return () => window.removeEventListener('journal-export', onExport);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function removeDeal(d: Deal): void {
    const it = d.itemId ? state.items.find((i) => i.id === d.itemId) : undefined;
    const prevStock = it?.stock;
    // removeDeal откатывает и влияние операции на склад
    dispatch({ type: 'removeDeal', id: d.id });
    const undo = (): void => {
      dispatch({ type: 'addDeal', deal: d });
      if (it && prevStock !== undefined) {
        dispatch({ type: 'updateItem', id: it.id, patch: { stock: prevStock } });
      }
    };
    const redo = (): void => {
      dispatch({ type: 'removeDeal', id: d.id });
    };
    const undoThis = armUndo(t.toasts.undoDelete, undo, redo);
    toast(t.journal.deleted, 4200, {
      label: t.toasts.undoAction,
      run: undoThis,
    });
  }

  const isDefaultFilters = typeF === 'all' && channelF === 'all' && !itemF && !dayF;

  return (
    <div className="page journal-page">
      {deals.length === 0 && (
        <div className="card">
          <div className="empty-state">
            <Icon name="book" size={36} />
            <div className="empty-state-title">{t.journal.emptyTitle}</div>
            <div className="muted">{t.journal.emptyText}</div>
          </div>
        </div>
      )}

      {deals.length > 0 && (
        <>
          {/* 2. компактная сводка */}
          <div className="card journal-summary">
            <div className="js-item" title={t.journal.tipSalesProfit}>
              <span className="js-label">{t.journal.salesProfit}</span>
              <b className={`js-value ${total >= 0 ? 'ok' : 'bad'}`}>
                {total >= 0 ? '+' : ''}
                {moneyCur(totalAnim, cur)}
              </b>
            </div>
            <div className="js-item js-item-ops" title={t.journal.tipOperations}>
              <span className="js-label">{t.journal.operations}</span>
              <b className="js-value js-ops">
                {t.journal.opsCount(buys.length, sells.length, otherCount, invCount)}
              </b>
            </div>
            <div className="js-item" title={t.journal.tipCommission}>
              <span className="js-label">{t.journal.commissionTotal}</span>
              <b className="js-value bad">−{moneyCur(commissionAnim, cur)}</b>
            </div>
          </div>

          {/* 3. кривая профита — на всю ширину, как таблица ниже */}
          <div className={`card journal-chart ${chartOpen ? 'open' : ''}`}>
            <div className="curve-head">
              <div className="card-title">{t.journal.curveTitle}</div>
              <div className="journal-chart-tools">
                <PeriodFilter value={period} onChange={(p) => { chartSwitched.current = true; setPeriod(p); }} />
                <button
                  type="button"
                  className={`icon-btn journal-chart-toggle ${chartOpen ? 'open' : ''}`}
                  onClick={() => setChartOpen((v) => !v)}
                  aria-expanded={chartOpen}
                  aria-label={t.journal.curveTitle}
                  title={t.journal.curveTitle}
                >
                  <Icon name="down" size={14} />
                </button>
              </div>
            </div>
            <div className="chart-body">
              <div className="chart-body-inner">
                <div key={period} className="chart-fade">
                <LineChart
                  key={period}
                  points={cumPoints}
                  currency={cur}
                  height={190}
                  valueLabel={t.journal.thProfit}
                  drawMs={chartSwitched.current ? 520 : 1050}
                />
                </div>
              </div>
            </div>
          </div>

          {/* 3. фильтры — в одну строку */}
          <div className="card journal-filters">
            <div className="jf-group jf-type">
              <span className="jf-label">{t.journal.fType}</span>
              <Select
                value={typeF}
                options={[
                  { value: 'all', label: t.journal.fAll },
                  { value: 'buy', label: t.journal.fBuy },
                  { value: 'sell', label: t.journal.fSell },
                  { value: 'inventory', label: t.journal.fInventory },
                  { value: 'other', label: t.journal.fOther },
                ]}
                onChange={(v) => patchF({ typeF: v as TypeFilter })}
              />
            </div>
            <div className="jf-group jf-channel">
              <span className="jf-label">{t.journal.fChannel}</span>
              <Select
                value={channelF}
                options={[
                  { value: 'all', label: t.journal.cAll },
                  { value: 'auction', label: t.journal.cAuction },
                  { value: 'direct', label: t.journal.cDirect },
                ]}
                onChange={(v) => patchF({ channelF: v as ChannelFilter })}
              />
            </div>
            <div className="jf-group jf-item">
              <span className="jf-label">{t.journal.fItem}</span>
              <Select
                value={itemF}
                options={[
                  { value: '', label: t.journal.allItems },
                  ...itemNames.map((n) => ({ value: n, label: n })),
                ]}
                onChange={(v) => patchF({ itemF: v })}
              />
            </div>
            <div className="jf-group jf-day-g">
              <span className="jf-label">{t.journal.fDay}</span>
              <div className="jf-day">
                <Select
                  value={dayF}
                  options={[{ value: '', label: t.journal.allDays }, ...days.map((d) => ({ value: d, label: d }))]}
                  onChange={(v) => patchF({ dayF: v })}
                />
                <div className="seg day-quick">
                  <button
                    className={`btn seg-btn ${dayF === todayKey ? 'active' : ''}`}
                    onClick={() => patchF({ dayF: dayF === todayKey ? '' : todayKey })}
                  >
                    {t.journal.dayToday}
                  </button>
                  <button
                    className={`btn seg-btn ${dayF === yesterdayKey ? 'active' : ''}`}
                    onClick={() => patchF({ dayF: dayF === yesterdayKey ? '' : yesterdayKey })}
                  >
                    {t.journal.dayYesterday}
                  </button>
                </div>
              </div>
            </div>
            <button
              type="button"
              className={`btn jf-reset ${!isDefaultFilters ? 'show' : ''}`}
              aria-hidden={isDefaultFilters}
              inert={isDefaultFilters}
              onClick={() => setFilters(DEFAULT_FILTERS)}
            >
              <Icon name="close" size={13} /> {t.journal.resetFilters}
            </button>
          </div>

          {/* 5. все операции */}
          <div className="card journal-ops-card">
            <div className="card-head journal-ops-head">
              <div className="card-title">
                {t.journal.allTitle} <span className="muted">· {filtered.length}</span>
              </div>
              <div className="journal-ops-tools">
                <div className="journal-month">
                  <span className="jm-label">{t.journal.monthLabel}</span>
                  <span className="jm-sep" />
                  <span className="jm-ops">
                    {monthStats.ops} {t.journal.opsShort}
                  </span>
                  <b className={`jm-profit ${monthStats.profit >= 0 ? 'ok' : 'bad'}`}>
                    {monthStats.profit >= 0 ? '+' : ''}
                    {moneyCur(monthStats.profit, cur)}
                  </b>
                </div>
                <button className="btn journal-tool-btn" onClick={() => void exportCsv()}>
                  <Icon name="save" size={14} /> {t.journal.export}
                </button>
                <button
                  className="btn btn-danger-ghost journal-tool-btn"
                  onClick={() => setClearOpen(true)}
                >
                  <Icon name="trash" size={14} /> {t.journal.clear}
                </button>
              </div>
            </div>
            {dayStats.length > 0 && (
              <div className="day-stats">
                {dayStats.map(([day, s]) => (
                  <div key={day} className="day-card">
                    <div className="day-card-top">
                      <span className="day-card-date">{day}</span>
                      <span className="day-card-ops">
                        {s.ops} {t.journal.opsShort}
                      </span>
                    </div>
                    <b className={`day-card-profit ${s.profit >= 0 ? 'ok' : 'bad'}`}>
                      {s.profit >= 0 ? '+' : ''}
                      {moneyCur(s.profit, cur)}
                    </b>
                  </div>
                ))}
              </div>
            )}
            {filtered.length === 0 && <div className="empty">{t.journal.noMatch}</div>}
            {filtered.length > 0 && (
              <div key={`${typeF}|${channelF}|${itemF}|${dayF}`} className="tbl-wrap scroll-y journal-tbl-wrap">
                <table className="tbl zebra journal-tbl">
                  <thead>
                    <tr>
                      <th>{t.journal.thDate}</th>
                      <th>{t.journal.thType}</th>
                      <th>{t.journal.thItem}</th>
                      <th className="num">{t.journal.thQty}</th>
                      <th className="num">{t.journal.thPrice}</th>
                      <th>{t.journal.thMoney}</th>
                      <th className="num">{t.journal.thProfit}</th>
                      <th aria-label={t.journal.delete} />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, visibleLimit).map((d, rowIdx) => {
                      const fee = d.kind === 'sell' ? d.price * d.qty - d.got : 0;
                      const name =
                        d.kind === 'other'
                          ? t.journal.otherName
                          : d.kind === 'inventory'
                            ? t.journal.inventoryName
                            : d.itemName;
                      const moneyTitle =
                        d.kind === 'sell'
                          ? t.journal.moneyTip(moneyCur(d.paid, cur), fee > 0 ? moneyCur(fee, cur) : '')
                          : undefined;
                      return (
                        <tr key={d.id} data-deal-id={d.id} className="j-row" style={{ animationDelay: `${Math.min(rowIdx, 10) * 16}ms` }}>
                          <td className="muted j-date">{dt(d.ts)}</td>
                          <td>
                            <div className="j-type">
                              <span
                                className={`chip ${
                                  d.kind === 'buy'
                                    ? 'tone-warn'
                                    : d.kind === 'sell'
                                      ? 'tone-ok'
                                      : ''
                                }`}
                              >
                                {d.kind === 'buy'
                                  ? t.journal.dealBuy
                                  : d.kind === 'sell'
                                    ? t.journal.dealSell
                                    : d.kind === 'inventory'
                                      ? t.journal.inventory
                                      : t.journal.other}
                              </span>
                              {d.kind === 'sell' && (
                                <span className={`chip ${d.channel === 'direct' ? 'tone-ok' : 'tone-warn'}`}>
                                  {d.channel === 'direct' ? t.journal.cDirect : t.journal.cAuction}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="j-item">
                            <span className="mono">{name}</span>
                            {d.note && <div className="hint muted">{d.note}</div>}
                          </td>
                          <td className="mono num">{d.qty !== 0 ? d.qty : '—'}</td>
                          <td className="mono num">{d.price > 0 ? moneyCur(d.price, cur) : '—'}</td>
                          <td className="mono j-money" title={moneyTitle}>
                            {d.kind === 'sell' && <span className="ok">+{moneyCur(d.got, cur)}</span>}
                            {d.kind === 'buy' && <span className="bad">−{moneyCur(d.paid, cur)}</span>}
                            {d.kind === 'other' && (
                              <span className={d.got > 0 ? 'ok' : 'bad'}>
                                {d.got > 0 ? `+${moneyCur(d.got, cur)}` : `−${moneyCur(d.paid, cur)}`}
                              </span>
                            )}
                            {d.kind === 'inventory' && <span className="muted">—</span>}
                          </td>
                          <td className={`mono num ${d.kind === 'sell' ? (d.profit >= 0 ? 'ok' : 'bad') : 'muted'}`}>
                            {d.kind === 'sell' ? `${d.profit >= 0 ? '+' : ''}${moneyCur(d.profit, cur)}` : '—'}
                          </td>
                          <td>
                            <div className="deal-actions">
                              <Tooltip title={t.journal.editDeal} text={t.journal.tipEdit}>
                                <button
                                  className="icon-btn"
                                  title={t.journal.editDeal}
                                  aria-label={t.journal.editDeal}
                                  onClick={() => setEditDeal(d)}
                                >
                                  <Icon name="edit" size={14} />
                                </button>
                              </Tooltip>
                              {d.kind !== 'other' && (
                                <Tooltip title={t.journal.repeatDeal} text={t.journal.tipRepeat}>
                                  <button
                                    className="icon-btn"
                                    title={t.journal.repeatDeal}
                                    aria-label={t.journal.repeatDeal}
                                    onClick={() => {
                                      const newId = uid();
                                      dispatch({ type: 'repeatDeal', id: d.id, newId });
                                      // отмена повтора: removeDeal сам вернёт остаток по stockDelta
                                      const undo = (): void => {
                                        dispatch({ type: 'removeDeal', id: newId });
                                      };
                                      const redo = (): void => {
                                        dispatch({ type: 'repeatDeal', id: d.id, newId });
                                      };
                                      const undoThis = armUndo(t.toasts.undoRepeat, undo, redo);
                                      toast(t.journal.repeated, 4200, {
                                        label: t.toasts.undoAction,
                                        run: undoThis,
                                      });
                                    }}
                                  >
                                    <Icon name="swap" size={14} />
                                  </button>
                                </Tooltip>
                              )}
                              <button
                                className="icon-btn danger"
                                title={t.journal.delete}
                                aria-label={t.journal.delete}
                                onClick={() => removeDeal(d)}
                              >
                                <Icon name="trash" size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {filtered.length > visibleLimit && (
              <div className="journal-more">
                <button className="btn" onClick={() => setVisibleLimit(filtered.length)}>
                  {t.journal.showAll(filtered.length)}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {editDeal && <DealEditModal deal={editDeal} onClose={() => setEditDeal(null)} />}

      <ConfirmModal
        open={clearOpen}
        title={t.journal.clearTitle}
        message={t.journal.clearText}
        confirmLabel={t.journal.clearConfirm}
        cancelLabel={t.common.cancel}
        onConfirm={() => {
          void backupNow(state);
          const prev = [...deals];
          dispatch({ type: 'clearDeals' });
          setClearOpen(false);
          toast(t.journal.clearedToast);
          armUndo(
            t.toasts.undoClear,
            () => {
              for (const d of [...prev].reverse()) dispatch({ type: 'addDeal', deal: d });
            },
            () => {
              dispatch({ type: 'clearDeals' });
            },
          );
        }}
        onCancel={() => setClearOpen(false)}
      />
    </div>
  );
}
