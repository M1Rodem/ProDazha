import { useMemo, type ReactElement } from 'react';
import './dashboard.css';
import { useApp } from '@/app/providers/StateProvider';
import { moneyCur, money, pct, dt } from '@/shared/lib/format';
import { marginTone, MARGIN_LABEL, profitPerUnit, marginPct, capitalOf, stockEconomics } from '@/shared/lib/calc';
import LineChart from '@/shared/ui/charts/LineChart';
import { Icon } from '@/shared/ui/Icon';

export default function Dashboard(): ReactElement {
  const { state } = useApp();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  const capital = capitalOf(state);
  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const totalProfit = capital - settings.startCapital;
  const units = items.reduce((s, i) => s + Math.max(0, i.stock), 0);

  const capPoints = useMemo(() => {
    let cap = settings.startCapital;
    const pts: Array<{
      value: number;
      label: string;
      sub?: string;
      delta?: string;
      deltaPositive?: boolean;
    }> = [{ value: cap, label: 'Старт' }];
    const older = [...deals].reverse();
    for (const d of older) {
      if (d.kind === 'buy') {
        cap -= d.paid;
        pts.push({
          value: cap,
          label: 'покупка',
          sub: `${d.itemName} · ${d.qty} шт · ${dt(d.ts)}`,
          delta: `−${money(d.paid)} потрачено`,
          deltaPositive: false,
        });
      } else {
        cap += d.got;
        pts.push({
          value: cap,
          label: 'продажа',
          sub: `${d.itemName} · ${d.qty} шт · ${dt(d.ts)}`,
          delta: `+${money(d.got)} получено`,
          deltaPositive: true,
        });
      }
    }
    return pts;
  }, [deals, settings.startCapital]);

  const buys = deals.filter((d) => d.kind === 'buy').length;
  const sells = deals.filter((d) => d.kind === 'sell').length;

  const recent = deals.slice(0, 7);
  const topMargin = useMemo(
    () =>
      [...items]
        .filter((i) => i.buy > 0)
        .sort((a, b) => marginPct(b.buy, b.sell, comm) - marginPct(a.buy, a.sell, comm))
        .slice(0, 6),
    [items, comm],
  );

  return (
    <div className="page">
      <div className="stat-grid">
        <div className="card stat">
          <div className="stat-label">
            <Icon name="dash" size={13} /> Капитал сейчас
          </div>
          <div className="stat-value accent">{moneyCur(capital, cur)}</div>
          <div className="stat-sub">
            старт {moneyCur(settings.startCapital, cur)} · профит всего{' '}
            <b className={totalProfit >= 0 ? 'ok' : 'bad'}>
              {totalProfit >= 0 ? '+' : ''}
              {moneyCur(totalProfit, cur)}
            </b>
          </div>
        </div>
        <div className="card stat">
          <div className="stat-label">
            <Icon name="warehouse" size={13} /> Вложено в склад
          </div>
          <div className="stat-value">{moneyCur(econ.invested, cur)}</div>
          <div className="stat-sub">{units} шт · по средней цене закупки</div>
        </div>
        <div className="card stat">
          <div className="stat-label">
            <Icon name="trend" size={13} /> Ожидаемый профит склада
          </div>
          <div className={`stat-value ${econ.profit >= 0 ? 'ok' : 'bad'}`}>
            {moneyCur(econ.profit, cur)}
          </div>
          <div className="stat-sub">продажа всего по ценам прайса</div>
        </div>
        <div className="card stat">
          <div className="stat-label">
            <Icon name="book" size={13} /> Операций
          </div>
          <div className="stat-value">{deals.length}</div>
          <div className="stat-sub">закупок {buys} · продаж {sells}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">Кривая капитала · наведи на точку</div>
          <span className="hint mono">пунктир — стартовый капитал</span>
        </div>
        <LineChart points={capPoints} currency={cur} height={280} baseline={{ value: settings.startCapital, label: 'Старт' }} />
      </div>

      <div className="dash-cols">
        <div className="card">
          <div className="card-title">Топ позиций · маржа</div>
          <div className="gift-rows">
            {topMargin.map((i) => {
              const m = marginPct(i.buy, i.sell, comm);
              const tone = marginTone(m);
              return (
                <div className="gift-row" key={i.id}>
                  <div className="gift-row-head">
                    <span className="gift-name">{i.name}</span>
                    <span className={`chip tone-${tone}`}>{MARGIN_LABEL[tone]}</span>
                  </div>
                  <div className="gift-row-nums mono">
                    {moneyCur(i.buy, cur)} → {moneyCur(i.sell, cur)}
                    <span className="muted">
                      {' '}
                      · {profitPerUnit(i.buy, i.sell, comm) >= 0 ? '+' : ''}
                      {moneyCur(profitPerUnit(i.buy, i.sell, comm), cur)}/шт · {pct(m)} · лот {i.lotSize}
                    </span>
                  </div>
                  <div className="mbar">
                    <div
                      className={`mbar-fill tone-bg-${tone}`}
                      style={{ width: `${Math.max(3, Math.min(100, m * 100))}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {topMargin.length === 0 && <div className="empty">Добавь позиции в прайсе.</div>}
          </div>
        </div>

        <div className="card">
          <div className="card-title">Последние операции</div>
          {recent.length === 0 && (
            <div className="empty">Операций пока нет — начни на вкладке «Скупка».</div>
          )}
          <div className="deal-mini">
            {recent.map((d) => (
              <div className="deal-mini-row" key={d.id}>
                <span className="muted">{dt(d.ts)}</span>
                <span className={`chip ${d.kind === 'buy' ? 'tone-warn' : 'tone-ok'}`}>
                  {d.kind === 'buy' ? 'покупка' : 'продажа'}
                </span>
                <span className="gift-name">{d.itemName}</span>
                <span className={d.kind === 'buy' ? 'warn' : d.profit >= 0 ? 'ok' : 'bad'}>
                  {d.kind === 'buy' ? `−${moneyCur(d.paid, cur)}` : `+${moneyCur(d.got, cur)}`}
                </span>
              </div>
            ))}
          </div>
          <div className="card-title" style={{ marginTop: 16 }}>
            Отслеживается на аукционе
          </div>
          <div className="tracked-mini mono muted">
            {items.filter((i) => i.auctionId).length === 0
              ? 'ничего — добавь в настройках'
              : items
                  .filter((i) => i.auctionId)
                  .map((i) => i.name)
                  .join(' · ')}
          </div>
        </div>
      </div>
    </div>
  );
}
