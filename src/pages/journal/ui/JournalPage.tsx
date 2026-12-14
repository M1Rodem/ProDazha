import { useMemo, useState, type ReactElement } from 'react';
import './journal.css';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { moneyCur, dt } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import LineChart from '@/shared/ui/charts/LineChart';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import Select from '@/shared/ui/Select';
import { Icon } from '@/shared/ui/Icon';

/** ключ дня для группировки/фильтра: дд.мм.гггг */
function dayKeyOf(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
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
  const comm = settings.commission;
  const [clearOpen, setClearOpen] = useState(false);
  // фильтры журнала
  const [typeF, setTypeF] = useState<'all' | 'buy' | 'sell'>('all');
  const [itemF, setItemF] = useState('');
  const [dayF, setDayF] = useState('');

  const sells = deals.filter((d) => d.kind !== 'buy');
  const buys = deals.filter((d) => d.kind === 'buy');
  const total = useMemo(() => sells.reduce((s, d) => s + d.profit, 0), [sells]);
  const commissionTotal = sells.reduce((s, d) => s + d.price * d.qty * comm, 0);

  // подытоги по дням: сколько сделок и профит за каждый день
  const dayStats = useMemo(() => {
    const m = new Map<string, { ops: number; profit: number }>();
    for (const d of deals) {
      if (d.kind === 'buy') continue;
      const k = dayKeyOf(d.ts);
      const e = m.get(k) ?? { ops: 0, profit: 0 };
      e.ops += 1;
      e.profit += d.profit;
      m.set(k, e);
    }
    return Array.from(m.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [deals]);

  // фильтрация: тип → предмет → день
  const filtered = useMemo(
    () =>
      deals.filter(
        (d) =>
          (typeF === 'all' || d.kind === typeF) &&
          (!itemF || d.itemName === itemF) &&
          (!dayF || dayKeyOf(d.ts) === dayF),
      ),
    [deals, typeF, itemF, dayF],
  );

  const itemNames = useMemo(() => Array.from(new Set(deals.map((d) => d.itemName))), [deals]);
  const days = useMemo(() => {
    const set = new Set<string>();
    for (const d of deals) {
      if (typeF !== 'all' && d.kind !== typeF) continue;
      if (itemF && d.itemName !== itemF) continue;
      set.add(dayKeyOf(d.ts));
    }
    return Array.from(set).sort().reverse();
  }, [deals, typeF, itemF]);

  const cumPoints = useMemo(() => {
    const older = [...deals].reverse().filter((d) => d.kind !== 'buy');
    let acc = 0;
    return older.map((d) => {
      acc += d.profit;
      return {
        value: acc,
        label: t.journal.dealSell,
        sub: t.dashboard.pointSub(d.itemName, d.qty, dt(d.ts)),
      };
    });
  }, [deals, t]);

  // переход с другой вкладки: скролл к строке операции и подсветка
  useFocusScroll({
    focusKey: focusDeal,
    onFocused,
    css: (id) => `.journal-tbl tr[data-deal-id="${CSS.escape(id)}"]`,
    className: 'flash-row',
  });

  return (
    <div className="page">
      {/* 1. шапка журнала — только когда есть операции */}
      {deals.length > 0 && (
        <div className="card journal-head">
          <div className="card-head">
            <div className="card-title">
              {t.journal.title} <span className="muted">· {deals.length}</span>
            </div>
            <button className="btn btn-danger-ghost" onClick={() => setClearOpen(true)}>
              <Icon name="trash" size={15} /> {t.journal.clear}
            </button>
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
          {/* 2. профит + операции, в ряд */}
          <div className="journal-cols">
            <div className="card stat">
              <div className="stat-label">{t.journal.salesProfit}</div>
              <div className="stat-value small accent">
                {total >= 0 ? '+' : ''}
                {moneyCur(total, cur)}
              </div>
            </div>
            <div className="card stat">
              <div className="stat-label">{t.journal.operations}</div>
              <div className="stat-value small">{t.journal.opsCount(buys.length, sells.length)}</div>
            </div>
            <div className="card stat">
              <div className="stat-label">{t.journal.commissionTotal}</div>
              <div className="stat-value small bad">−{moneyCur(commissionTotal, cur)}</div>
            </div>
          </div>

          {/* 3. кривая профита */}
          <div className="card">
            <div className="card-title">{t.journal.curveTitle}</div>
            <LineChart points={cumPoints} currency={cur} height={260} valueLabel={t.journal.thProfit} />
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
            {filtered.length !== deals.length && (
              <span className="muted journal-filtered">{t.journal.filtered(filtered.length)}</span>
            )}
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
                    <th>{t.journal.thItem}</th>
                    <th>{t.journal.thQty}</th>
                    <th>{t.journal.thPrice}</th>
                    <th>{t.journal.thPaid}</th>
                    <th>{t.journal.thGot}</th>
                    <th>{t.journal.thProfit}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d) => (
                    <tr key={d.id} data-deal-id={d.id}>
                      <td className="muted">{dt(d.ts)}</td>
                      <td>
                        <span className={`chip ${d.kind === 'buy' ? 'tone-warn' : 'tone-ok'}`}>
                          {d.kind === 'buy' ? t.journal.dealBuy : t.journal.dealSell}
                        </span>
                      </td>
                      <td>{d.itemName}</td>
                      <td className="mono num">{d.qty}</td>
                      <td className="mono num">{d.price > 0 ? moneyCur(d.price, cur) : '—'}</td>
                      <td className="mono num">{moneyCur(d.paid, cur)}</td>
                      <td className="mono num">{d.got > 0 ? moneyCur(d.got, cur) : '—'}</td>
                      <td className={`mono num ${d.kind === 'buy' ? 'muted' : 'accent'}`}>
                        {d.kind === 'buy' ? '—' : `${d.profit >= 0 ? '+' : ''}${moneyCur(d.profit, cur)}`}
                      </td>
                      <td>
                        <button
                          className="icon-btn"
                          title={t.journal.delete}
                          onClick={() => dispatch({ type: 'removeDeal', id: d.id })}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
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
            dispatch({ type: 'clearDeals' });
            setClearOpen(false);
            toast(t.journal.clearedToast);
          }}
          onCancel={() => setClearOpen(false)}
        />
    </div>
  );
}
