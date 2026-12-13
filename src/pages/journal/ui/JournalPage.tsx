import { useEffect, useMemo, useState, type ReactElement } from 'react';
import './journal.css';
import { useApp } from '@/app/providers/StateProvider';
import { useI18n } from '@/shared/i18n';
import { moneyCur, dt } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import LineChart from '@/shared/ui/charts/LineChart';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import { Icon } from '@/shared/ui/Icon';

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

  const sells = deals.filter((d) => d.kind !== 'buy');
  const buys = deals.filter((d) => d.kind === 'buy');
  const total = useMemo(() => sells.reduce((s, d) => s + d.profit, 0), [sells]);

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
  useEffect(() => {
    if (!focusDeal) return;
    const el = document.querySelector<HTMLElement>(`.journal-tbl tr[data-deal-id="${CSS.escape(focusDeal)}"]`);
    if (!el) {
      onFocused?.();
      return;
    }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.add('flash-row');
    const timer = window.setTimeout(() => {
      el.classList.remove('flash-row');
      onFocused?.();
    }, 1600);
    return () => {
      window.clearTimeout(timer);
      el.classList.remove('flash-row');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusDeal]);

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
          </div>

          {/* 3. кривая профита */}
          <div className="card">
            <div className="card-title">{t.journal.curveTitle}</div>
            <LineChart points={cumPoints} currency={cur} height={260} valueLabel={t.journal.thProfit} />
          </div>

          {/* 4. все операции */}
          <div className="card">
            <div className="card-title">{t.journal.allTitle}</div>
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
                  {deals.map((d) => (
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
