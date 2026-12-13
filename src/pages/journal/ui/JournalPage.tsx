import { useMemo, useState, type ReactElement } from 'react';
import './journal.css';
import { useApp } from '@/app/providers/StateProvider';
import { moneyCur, dt } from '@/shared/lib/format';
import LineChart from '@/shared/ui/charts/LineChart';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import { Icon } from '@/shared/ui/Icon';

export default function Journal(): ReactElement {
  const { state, dispatch } = useApp();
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
        label: 'продажа',
        sub: `${d.itemName} · ${d.qty} шт · ${dt(d.ts)}`,
      };
    });
  }, [deals]);

  return (
    <div className="page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">
            Журнал операций <span className="muted">· {deals.length}</span>
          </div>
          {deals.length > 0 && (
            <button className="btn btn-danger-ghost" onClick={() => setClearOpen(true)}>
              <Icon name="trash" size={15} /> Очистить
            </button>
          )}
        </div>

        {clearOpen && (
          <ConfirmModal
            open
            title="Очистить журнал?"
            message="Все операции будут удалены без возможности восстановления. История профита тоже обнулится."
            confirmLabel="Очистить"
            cancelLabel="Отмена"
            onConfirm={() => {
              dispatch({ type: 'clearDeals' });
              setClearOpen(false);
            }}
            onCancel={() => setClearOpen(false)}
          />
        )}

        {deals.length === 0 ? (
          <div className="empty-state">
            <Icon name="book" size={36} />
            <div className="empty-state-title">Журнал пуст</div>
            <div className="muted">
              Покупки и продажи записываются на вкладках «Скупка» и «Продажа» — здесь будет вся
              история и кривая профита.
            </div>
          </div>
        ) : (
          <>
            <div className="stat-grid kpi">
              <div className="stat mini">
                <div className="stat-label">Профит продаж</div>
                <div className={`stat-value small ${total >= 0 ? 'ok' : 'bad'}`}>
                  {total >= 0 ? '+' : ''}
                  {moneyCur(total, cur)}
                </div>
              </div>
              <div className="stat mini">
                <div className="stat-label">Операций</div>
                <div className="stat-value small">
                  {buys.length} закуп / {sells.length} продаж
                </div>
              </div>
            </div>

            <div className="card inner-card">
              <div className="card-title">Кривая профита · наведи на точку</div>
              <LineChart points={cumPoints} currency={cur} height={260} valueLabel="Профит всего" />
            </div>

            <div className="card inner-card">
              <div className="card-title">Все операции</div>
              <div className="tbl-wrap scroll-y">
                <table className="tbl zebra journal-tbl">
                  <thead>
                    <tr>
                      <th>Дата</th>
                      <th>Тип</th>
                      <th>Предмет</th>
                      <th>Кол-во</th>
                      <th>Цена/шт</th>
                      <th>Отдал / себест.</th>
                      <th>Получил</th>
                      <th>Профит</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {deals.map((d) => (
                      <tr key={d.id}>
                        <td className="muted">{dt(d.ts)}</td>
                        <td>
                          <span className={`chip ${d.kind === 'buy' ? 'tone-warn' : 'tone-ok'}`}>
                            {d.kind === 'buy' ? 'покупка' : 'продажа'}
                          </span>
                        </td>
                        <td>{d.itemName}</td>
                        <td className="mono num">{d.qty}</td>
                        <td className="mono num">{d.price > 0 ? moneyCur(d.price, cur) : '—'}</td>
                        <td className="mono num">{moneyCur(d.paid, cur)}</td>
                        <td className="mono num">{d.got > 0 ? moneyCur(d.got, cur) : '—'}</td>
                        <td
                          className={`mono num ${d.kind === 'buy' ? 'muted' : d.profit >= 0 ? 'ok' : 'bad'}`}
                        >
                          {d.kind === 'buy' ? '—' : `${d.profit >= 0 ? '+' : ''}${moneyCur(d.profit, cur)}`}
                        </td>
                        <td>
                          <button
                            className="icon-btn"
                            title="Удалить"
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
      </div>
    </div>
  );
}
