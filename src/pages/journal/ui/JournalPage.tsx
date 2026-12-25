import { useMemo, useState, type ReactElement } from 'react';
import './journal.css';
import { invoke } from '@tauri-apps/api/core';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { moneyCur, dt } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { backupNow } from '@/shared/lib/backups';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import LineChart from '@/shared/ui/charts/LineChart';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import Select from '@/shared/ui/Select';
import StatCard from '@/shared/ui/StatCard';
import PeriodFilter, { periodStart, type Period } from '@/shared/ui/PeriodFilter';
import { Icon } from '@/shared/ui/Icon';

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
  // фильтры журнала
  const [typeF, setTypeF] = useState<'all' | 'buy' | 'sell' | 'other'>('all');
  const [channelF, setChannelF] = useState<'all' | 'auction' | 'direct'>('all');
  const [itemF, setItemF] = useState('');
  const [dayF, setDayF] = useState('');

  const sells = deals.filter((d) => d.kind === 'sell');
  const buys = deals.filter((d) => d.kind === 'buy');
  const total = useMemo(() => sells.reduce((s, d) => s + d.profit, 0), [sells]);
  // комиссия сделки = цена×кол-во − чистыми (факт, по каждому каналу своя ставка)
  const commissionTotal = sells.reduce((s, d) => s + (d.price * d.qty - d.got), 0);

  // подытоги по дням: сколько сделок и профит за каждый день (сортировка по реальному времени)
  const dayStats = useMemo(() => {
    const m = new Map<string, { ts: number; ops: number; profit: number }>();
    for (const d of deals) {
      if (d.kind === 'buy') continue;
      const k = dayKeyOf(d.ts);
      const e = m.get(k) ?? { ts: dayStartOf(d.ts), ops: 0, profit: 0 };
      e.ops += 1;
      e.profit += d.profit;
      m.set(k, e);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].ts - a[1].ts);
  }, [deals]);

  // фильтрация: тип → канал → предмет → день
  const filtered = useMemo(
    () =>
      deals.filter(
        (d) =>
          (typeF === 'all' || d.kind === typeF) &&
          (channelF === 'all' ||
            d.kind === 'buy' ||
            (d.kind === 'sell' && (d.channel ?? 'auction') === channelF)) &&
          (!itemF || d.itemName === itemF) &&
          (!dayF || dayKeyOf(d.ts) === dayF),
      ),
    [deals, typeF, channelF, itemF, dayF],
  );

  const itemNames = useMemo(() => Array.from(new Set(deals.map((d) => d.itemName))), [deals]);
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
      const path = await invoke<string | null>('export_csv_dialog');
      if (!path) return;
      const head = ['Дата', 'Тип', 'Канал', 'Предмет', 'Кол-во', 'Цена/шт', 'Отдал/Себест.', 'Получил', 'Комиссия', 'Профит'];
      const rows = filtered.map((d) => [
        dt(d.ts),
        d.kind === 'buy' ? t.journal.dealBuy : d.kind === 'other' ? t.journal.other : t.journal.dealSell,
        d.kind === 'sell' ? (d.channel === 'direct' ? t.journal.cDirect : t.journal.cAuction) : '—',
        d.kind === 'other' ? t.journal.otherName : d.itemName,
        d.qty > 0 ? String(d.qty) : '—',
        d.price > 0 ? String(d.price) : '—',
        String(d.paid),
        String(d.got),
        d.kind === 'sell' ? String(d.price * d.qty - d.got) : '0',
        d.kind === 'sell' ? String(d.profit) : '0',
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

  return (
    <div className="page">
      {/* 1. шапка журнала — только когда есть операции */}
      {deals.length > 0 && (
        <div className="card journal-head">
          <div className="card-head">
            <div className="card-title">
              {t.journal.title} <span className="muted">· {deals.length}</span>
            </div>
            <div className="btn-row" style={{ gap: 8 }}>
              <button className="btn" onClick={() => void exportCsv()}>
                <Icon name="save" size={15} /> {t.journal.export}
              </button>
              <button className="btn btn-danger-ghost" onClick={() => setClearOpen(true)}>
                <Icon name="trash" size={15} /> {t.journal.clear}
              </button>
            </div>
          </div>
        </div>
      )}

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
          {/* 2. профит + операции + комиссии, в ряд */}
          <div className="journal-cols">
            <StatCard
              label={t.journal.salesProfit}
              valueClass="small accent"
              value={`${total >= 0 ? '+' : ''}${moneyCur(total, cur)}`}
            />
            <StatCard
              label={t.journal.operations}
              valueClass="small"
              value={t.journal.opsCount(buys.length, sells.length)}
            />
            <StatCard
              label={t.journal.commissionTotal}
              valueClass="small bad"
              value={`−${moneyCur(commissionTotal, cur)}`}
            />
          </div>

          {/* 3. кривая профита */}
          <div className="card">
            <div className="curve-head">
              <div className="card-title">{t.journal.curveTitle}</div>
              <PeriodFilter value={period} onChange={setPeriod} />
            </div>
            <LineChart key={period} points={cumPoints} currency={cur} height={260} valueLabel={t.journal.thProfit} />
          </div>

          {/* 4. фильтры */}
          <div className="card journal-filters">
            <div className="seg">
              <button
                className={`btn seg-btn ${typeF === 'all' ? 'active' : ''}`}
                onClick={() => setTypeF('all')}
              >
                {t.journal.fAll}
              </button>
              <button
                className={`btn seg-btn ${typeF === 'buy' ? 'active' : ''}`}
                onClick={() => setTypeF('buy')}
              >
                {t.journal.fBuy}
              </button>
              <button
                className={`btn seg-btn ${typeF === 'sell' ? 'active' : ''}`}
                onClick={() => setTypeF('sell')}
              >
                {t.journal.fSell}
              </button>
              <button
                className={`btn seg-btn ${typeF === 'other' ? 'active' : ''}`}
                onClick={() => setTypeF('other')}
              >
                {t.journal.fOther}
              </button>
            </div>
            <div className="seg">
              <button
                className={`btn seg-btn ${channelF === 'all' ? 'active' : ''}`}
                onClick={() => setChannelF('all')}
              >
                {t.journal.cAll}
              </button>
              <button
                className={`btn seg-btn ${channelF === 'auction' ? 'active' : ''}`}
                onClick={() => setChannelF('auction')}
              >
                {t.journal.cAuction}
              </button>
              <button
                className={`btn seg-btn ${channelF === 'direct' ? 'active' : ''}`}
                onClick={() => setChannelF('direct')}
              >
                {t.journal.cDirect}
              </button>
            </div>
            <Select
              value={itemF}
              options={[
                { value: '', label: t.journal.allItems },
                ...itemNames.map((n) => ({ value: n, label: n })),
              ]}
              onChange={setItemF}
            />
            <Select
              value={dayF}
              options={[{ value: '', label: t.journal.allDays }, ...days.map((d) => ({ value: d, label: d }))]}
              onChange={setDayF}
            />
          </div>

          {/* 5. все операции */}
          <div className="card">
            <div className="card-title">
              {t.journal.allTitle} <span className="muted">· {filtered.length}</span>
            </div>
            {dayStats.length > 0 && (
              <div className="day-stats">
                {dayStats.map(([day, s]) => (
                  <span key={day} className="day-stat">
                    {day}: {s.ops} {t.journal.opsShort} ·{' '}
                    <b className={s.profit >= 0 ? 'accent' : 'bad'}>
                      {s.profit >= 0 ? '+' : ''}
                      {moneyCur(s.profit, cur)}
                    </b>
                  </span>
                ))}
              </div>
            )}
            {filtered.length === 0 && <div className="empty">{t.journal.noMatch}</div>}
            <div className="tbl-wrap scroll-y">
              <table className="tbl zebra journal-tbl">
                <thead>
                  <tr>
                    <th>{t.journal.thDate}</th>
                    <th>{t.journal.thType}</th>
                    <th>{t.journal.thChannel}</th>
                    <th>{t.journal.thItem}</th>
                    <th>{t.journal.thQty}</th>
                    <th>{t.journal.thPrice}</th>
                    <th>{t.journal.thCommission}</th>
                    <th>{t.journal.thPaid}</th>
                    <th>{t.journal.thGot}</th>
                    <th>{t.journal.thProfit}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d) => {
                    const fee = d.kind === 'sell' ? d.price * d.qty - d.got : 0;
                    return (
                    <tr key={d.id} data-deal-id={d.id}>
                      <td className="muted">{dt(d.ts)}</td>
                      <td>
                        <span className={`chip ${d.kind === 'buy' ? 'tone-warn' : d.kind === 'sell' ? 'tone-ok' : ''}`}>
                          {d.kind === 'buy' ? t.journal.dealBuy : d.kind === 'sell' ? t.journal.dealSell : t.journal.other}
                        </span>
                      </td>
                      <td>
                        {d.kind === 'sell' ? (
                          <span className={`chip ${d.channel === 'direct' ? 'tone-ok' : 'tone-warn'}`}>
                            {d.channel === 'direct' ? t.journal.cDirect : t.journal.cAuction}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>{d.kind === 'other' ? t.journal.otherName : d.itemName}</td>
                      <td className="mono num">{d.qty > 0 ? d.qty : '—'}</td>
                      <td className="mono num">{d.price > 0 ? moneyCur(d.price, cur) : '—'}</td>
                      <td className="mono num">
                        {d.kind === 'sell' && fee > 0 ? (
                          <span className="bad">−{moneyCur(fee, cur)}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="mono num">{d.paid > 0 ? moneyCur(d.paid, cur) : '—'}</td>
                      <td className="mono num">{d.got > 0 ? moneyCur(d.got, cur) : '—'}</td>
                      <td className={`mono num ${d.kind === 'sell' ? 'accent' : 'muted'}`}>
                        {d.kind === 'sell' ? `${d.profit >= 0 ? '+' : ''}${moneyCur(d.profit, cur)}` : '—'}
                      </td>
                      <td>
                        <button
                          className="icon-btn danger"
                          title={t.journal.delete}
                          onClick={() => {
                            dispatch({ type: 'removeDeal', id: d.id });
                            toast(t.journal.deleted, 4200, {
                              label: t.journal.undo,
                              run: () => dispatch({ type: 'addDeal', deal: d }),
                            });
                          }}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        open={clearOpen}
        title={t.journal.clearTitle}
          message={t.journal.clearText}
          confirmLabel={t.journal.clearConfirm}
          cancelLabel={t.common.cancel}
          onConfirm={() => {
            void backupNow(state);
            dispatch({ type: 'clearDeals' });
            setClearOpen(false);
            toast(t.journal.clearedToast);
          }}
          onCancel={() => setClearOpen(false)}
        />
    </div>
  );
}
