import { useMemo, useState, type ReactElement } from 'react';
import './dashboard.css';
import { useApp } from '@/entities/app-state';
import { moneyCur, money, pct, dt } from '@/shared/lib/format';
import { marginTone, profitPerUnit, marginPct, capitalOf, stockEconomics } from '@/shared/lib/calc';
import type { NavFocus } from '@/shared/lib/nav';
import { useI18n } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import LineChart from '@/shared/ui/charts/LineChart';
import { Icon } from '@/shared/ui/Icon';

interface Props {
  go(tab: string, focus?: NavFocus): void;
}

export default function DashboardPage({ go }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  const capital = capitalOf(state);
  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const totalProfit = capital - settings.startCapital;
  const units = items.reduce((s, i) => s + Math.max(0, i.stock), 0);
  // профит за сегодня и за 7 дней
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const todayProfit = deals
    .filter((d) => d.kind !== 'buy' && d.ts >= dayStart.getTime())
    .reduce((s, d) => s + d.profit, 0);
  const weekProfit = deals
    .filter((d) => d.kind !== 'buy' && d.ts >= dayStart.getTime() - 6 * 86400000)
    .reduce((s, d) => s + d.profit, 0);
  const goal = settings.targetDaily;
  const goalPct = goal > 0 ? Math.max(0, Math.min(100, Math.round((todayProfit / goal) * 100))) : 0;
  const goalDone = goal > 0 && todayProfit >= goal;

  const [editCap, setEditCap] = useState(false);
  const capModal = useModalLifecycle(editCap);
  const [capInput, setCapInput] = useState('');
  const [capConfirm, setCapConfirm] = useState(false);
  // цель на день: живёт в шапке дашборда
  const [editGoal, setEditGoal] = useState(false);
  const goalModal = useModalLifecycle(editGoal);
  const [goalInput, setGoalInput] = useState('');

  // «Сохранить» открывает подтверждение: журнал и склад будут сброшены
  function saveCap(): void {
    if ((Number(capInput) || 0) < 0) return;
    setCapConfirm(true);
  }

  // «Сохранить» в модалке цели
  function saveGoal(): void {
    dispatch({
      type: 'updateSettings',
      patch: { targetDaily: Math.max(0, Math.floor(Number(goalInput) || 0)) },
    });
    setEditGoal(false);
  }

  const capPoints = useMemo(() => {
    let cap = settings.startCapital;
    const pts: Array<{
      value: number;
      label: string;
      sub?: string;
      delta?: string;
      deltaPositive?: boolean;
    }> = [{ value: cap, label: t.dashboard.pointStart }];
    const older = [...deals].reverse();
    for (const d of older) {
      if (d.kind === 'buy') {
        cap -= d.paid;
        pts.push({
          value: cap,
          label: t.dashboard.pointBuy,
          sub: t.dashboard.pointSub(d.itemName, d.qty, dt(d.ts)),
          delta: t.dashboard.deltaSpent(money(d.paid)),
          deltaPositive: false,
        });
      } else {
        cap += d.got;
        pts.push({
          value: cap,
          label: t.dashboard.pointSell,
          sub: t.dashboard.pointSub(d.itemName, d.qty, dt(d.ts)),
          delta: t.dashboard.deltaGot(money(d.got)),
          deltaPositive: true,
        });
      }
    }
    return pts;
  }, [deals, settings.startCapital, t]);

  const buys = deals.filter((d) => d.kind === 'buy').length;
  const sells = deals.filter((d) => d.kind === 'sell').length;

  const recent = deals.slice(0, 7);
  const topMargin = useMemo(
    () =>
      [...items]
        .filter((i) => i.buy > 0 && i.sell > 0)
        .sort((a, b) => marginPct(b.buy, b.sell, comm) - marginPct(a.buy, a.sell, comm))
        .slice(0, 6),
    [items, comm],
  );

  return (
    <div className="page">
      {/* цель на день — в шапке дашборда */}
      <div className={`page-goal ${goalPct >= 100 ? 'done' : ''}`}>
        <span className="page-goal-label">
          <Icon name="trend" size={13} /> {t.dashboard.goalTitleDay}
        </span>
        {goal > 0 ? (
          <>
            <b className={`page-goal-num ${goalDone ? 'ok' : 'accent'}`}>
              {moneyCur(useCountUp(todayProfit), cur)}
            </b>
            <span className="muted">/ {moneyCur(goal, cur)}</span>
            <div className="goal-bar">
              <div
                className={`goal-fill ${goalDone ? 'done' : ''}`}
                style={{ width: `${goalPct}%` }}
              />
            </div>
            <span className={`page-goal-pct ${goalDone ? 'ok' : 'muted'}`}>{goalPct}%</span>
          </>
        ) : (
          <span className="muted">{t.dashboard.goalNone}</span>
        )}
        <button
          className="icon-btn page-goal-edit"
          title={t.dashboard.editGoal}
          onClick={() => {
            setGoalInput(goal > 0 ? String(goal) : '');
            setEditGoal(true);
          }}
        >
          <Icon name="edit" size={13} />
        </button>
      </div>

      {goalModal.visible && (
        <div
          className={`modal-overlay ${goalModal.closing ? 'closing' : ''}`}
          onClick={() => setEditGoal(false)}
        >
          <div
            className={`modal ${goalModal.closing ? 'closing' : ''}`}
            style={{ width: 'min(480px, calc(100vw - 48px))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-title">{t.dashboard.editGoal}</div>
            <label className="fld">
              <span>{t.settings.targetDaily}</span>
              <input
                className="in mono"
                type="number"
                min={0}
                autoFocus
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveGoal();
                  if (e.key === 'Escape') setEditGoal(false);
                }}
              />
            </label>
            <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setEditGoal(false)}>
                {t.common.cancel}
              </button>
              <button className="btn btn-accent" onClick={saveGoal}>
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="stat-grid">
        <div className="card stat">
          <div className="stat-label with-icon">
            <Icon name="dash" size={13} /> {t.dashboard.capital}
            <button
              className="icon-btn cap-edit"
              title={t.dashboard.editCapital}
              onClick={() => {
                setCapInput(settings.startCapital === 0 ? '' : String(settings.startCapital));
                setEditCap(true);
              }}
            >
              <Icon name="edit" size={13} />
            </button>
          </div>
          <div className="stat-value accent">{moneyCur(useCountUp(capital), cur)}</div>
          <div className="stat-sub">
            {t.dashboard.capitalSub(moneyCur(settings.startCapital, cur), `${totalProfit >= 0 ? '+' : ''}${moneyCur(totalProfit, cur)}`)}
          </div>
          <div className="stat-sub">
            {t.dashboard.todayProfit(
              `${todayProfit >= 0 ? '+' : ''}${moneyCur(todayProfit, cur)}`,
              `${weekProfit >= 0 ? '+' : ''}${moneyCur(weekProfit, cur)}`,
            )}
          </div>
        </div>
        <div className="card stat clickable" title={t.common.openInStock} onClick={() => go('stock')}>
          <div className="stat-label with-icon">
            <Icon name="warehouse" size={13} /> {t.dashboard.invested}
          </div>
          <div className="stat-value">{moneyCur(econ.invested, cur)}</div>
          <div className="stat-sub">{t.dashboard.investedSub(units)}</div>
        </div>
        <div className="card stat clickable" title={t.common.openInStock} onClick={() => go('stock')}>
          <div className="stat-label with-icon">
            <Icon name="trend" size={13} /> {t.dashboard.stockProfit}
          </div>
          <div className="stat-value accent">
            {moneyCur(econ.profit, cur)}
          </div>
        </div>
        <div className="card stat clickable" title={t.common.openInJournal} onClick={() => go('journal')}>
          <div className="stat-label with-icon">
            <Icon name="book" size={13} /> {t.dashboard.dealsCount(buys, sells)}
          </div>
        </div>
      </div>

      {capModal.visible && (
        <div
          className={`modal-overlay ${capModal.closing ? 'closing' : ''}`}
          onClick={() => setEditCap(false)}
        >
          <div
            className={`modal ${capModal.closing ? 'closing' : ''}`}
            style={{ width: 'min(480px, calc(100vw - 48px))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="card-title">{t.dashboard.editCapital}</div>
            <label className="fld">
              <span>{t.dashboard.capital}</span>
              <input
                className="in mono"
                type="number"
                autoFocus
                value={capInput}
                onChange={(e) => setCapInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveCap();
                  if (e.key === 'Escape') setEditCap(false);
                }}
              />
            </label>
            <div className="hint accent" style={{ marginTop: 6 }}>
              {t.dashboard.capWillBecome} {moneyCur(Number(capInput) || 0, cur)}
            </div>
            <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setEditCap(false)}>
                {t.common.cancel}
              </button>
              <button className="btn btn-accent" onClick={saveCap}>
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {capConfirm && (
        <ConfirmModal
          open
          title={t.dashboard.editCapital}
          message={t.dashboard.capResetWarn}
          confirmLabel={t.common.confirm}
          cancelLabel={t.common.cancel}
          onConfirm={() => {
            dispatch({ type: 'applyCapital', value: Math.max(0, Number(capInput) || 0) });
            setCapConfirm(false);
            setEditCap(false);
          }}
          onCancel={() => setCapConfirm(false)}
        />
      )}

      <div className="card">
        <div className="card-title">{t.dashboard.curveTitle}</div>
        <LineChart points={capPoints} currency={cur} height={280} baseline={{ value: settings.startCapital }} />
      </div>

      <div className="dash-cols">
        <div className="card">
          <div className="card-title">{t.dashboard.topTitle}</div>
          <div className="gift-rows">
            {topMargin.map((i) => {
              const m = marginPct(i.buy, i.sell, comm);
              const tone = marginTone(m);
              return (
                <div
                  className="gift-row clickable"
                  key={i.id}
                  title={t.common.openInStock}
                  onClick={() => go('stock', { stockItem: i.id })}
                >
                  <div className="gift-row-head">
                    <span className="gift-name">{i.name}</span>
                    <span className={`chip tone-${tone}`}>{t.marginTone[tone]}</span>
                  </div>
                  <div className="gift-row-nums mono">
                    {moneyCur(i.buy, cur)}
                    <Icon name="swap" size={11} />
                    <span className="muted">
                      {' '}
                      {moneyCur(i.sell, cur)} · {profitPerUnit(i.buy, i.sell, comm) >= 0 ? '+' : ''}
                      {moneyCur(profitPerUnit(i.buy, i.sell, comm), cur)}/{t.dashboard.pcs} · {pct(m)} · {t.dashboard.lot} {i.lotSize}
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
            {topMargin.length === 0 && <div className="empty">{t.dashboard.topEmpty}</div>}
          </div>
        </div>

        <div className="card">
          <div className="card-title">{t.dashboard.recentTitle}</div>
          {recent.length === 0 && (
            <div className="empty">{t.dashboard.recentEmpty}</div>
          )}
          <div className="deal-mini">
            {recent.map((d) => (
              <div
                className="deal-mini-row clickable"
                key={d.id}
                title={t.common.openInJournal}
                onClick={() => go('journal', { deal: d.id })}
              >
                <span className="muted">{dt(d.ts)}</span>
                <span className={`chip ${d.kind === 'buy' ? 'tone-warn' : 'tone-ok'}`}>
                  {d.kind === 'buy' ? t.dashboard.dealBuy : t.dashboard.dealSell}
                </span>
                <span className="gift-name">{d.itemName}</span>
                <span className="accent">
                  {d.kind === 'buy' ? `−${moneyCur(d.paid, cur)}` : `+${moneyCur(d.got, cur)}`}
                </span>
              </div>
            ))}
          </div>
          <div className="card-title" style={{ marginTop: 16 }}>
            {t.dashboard.trackedTitle}
          </div>
          <div className="tracked-mini mono muted">
            {items.filter((i) => i.auctionId).length === 0
              ? t.dashboard.trackedEmpty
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
