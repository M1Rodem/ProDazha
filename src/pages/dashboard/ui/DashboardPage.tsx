import { useMemo, useState, type ReactElement } from 'react';
import './dashboard.css';
import { useApp } from '@/entities/app-state';
import { moneyCur, money, pct, dt } from '@/shared/lib/format';
import { marginTone, profitPerUnit, marginPct, capitalOf, stockEconomics } from '@/shared/lib/calc';
import { backupNow } from '@/shared/lib/backups';
import type { NavFocus } from '@/shared/lib/nav';
import { useI18n } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { armUndo } from '@/shared/lib/undo';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import PromptModal from '@/shared/ui/PromptModal';
import PeriodFilter, { periodStart, type Period } from '@/shared/ui/PeriodFilter';
import LineChart from '@/shared/ui/charts/LineChart';
import StatCard from '@/shared/ui/StatCard';
import { Icon } from '@/shared/ui/Icon';
import Tooltip from '@/shared/ui/Tooltip';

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

  const [editCap, setEditCap] = useState(false);
  const capModal = useModalLifecycle(editCap);
  const [capInput, setCapInput] = useState(0);
  const [capConfirm, setCapConfirm] = useState(false);
  // поправка капитала «за другое»: дельта между введённым и текущим
  const [capFixOpen, setCapFixOpen] = useState(false);
  const [fixDelta, setFixDelta] = useState(0);

  // «Сохранить» открывает подтверждение: журнал будет сброшен
  function saveCap(): void {
    if (capInput < 0) return;
    setCapConfirm(true);
  }

  // период кривой капитала
  const [period, setPeriod] = useState<Period>('all');

  const capPoints = useMemo(() => {
    const startTs = periodStart(period);
    // база капитала на начало периода: всё, что было до него
    // («Всё время» → база = стартовый капитал, сделки только в точках — без двойного счёта)
    let cap = settings.startCapital;
    const older = startTs === null ? [] : [...deals].reverse().filter((d) => d.ts < startTs);
    for (const d of older) {
      if (d.kind === 'buy') cap -= d.paid;
      else if (d.kind === 'other') cap += d.got - d.paid;
      else if (d.kind === 'sell') cap += d.got;
      // inventory: остаток без движения денег — капитал не меняет
    }
    // точки внутри периода
    const inPeriod = startTs === null ? [...deals].reverse() : [...deals].reverse().filter((d) => d.ts >= startTs);
    const pts: Array<{
      value: number;
      label: string;
      sub?: string;
      delta?: string;
      deltaPositive?: boolean;
      ts?: number;
    }> = [{ value: cap, label: t.dashboard.pointStart }];
    for (const d of inPeriod) {
      if (d.kind === 'buy') {
        cap -= d.paid;
        pts.push({
          value: cap,
          ts: d.ts,
          label: t.dashboard.pointBuy,
          sub: t.dashboard.pointSub(d.itemName, d.qty, dt(d.ts)),
          delta: t.dashboard.deltaSpent(money(d.paid)),
          deltaPositive: false,
        });
      } else if (d.kind === 'other') {
        const delta = d.got - d.paid;
        cap += delta;
        pts.push({
          value: cap,
          ts: d.ts,
          label: t.dashboard.pointOther,
          delta: `${delta >= 0 ? '+' : ''}${money(delta)}`,
          deltaPositive: delta >= 0,
        });
      } else if (d.kind === 'sell') {
        cap += d.got;
        pts.push({
          value: cap,
          ts: d.ts,
          label: t.dashboard.pointSell,
          sub: t.dashboard.pointSub(d.itemName, d.qty, dt(d.ts)),
          delta: t.dashboard.deltaGot(money(d.got)),
          deltaPositive: true,
        });
      }
    }
    return pts;
  }, [deals, settings.startCapital, t, period]);

  // прибыль за сегодня + сравнение со вчера
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const today = deals.filter((d) => d.ts >= dayStart.getTime());
  const todaySells = today.filter((d) => d.kind === 'sell');
  const todayProfit = todaySells.reduce((s, d) => s + d.profit, 0);
  const dayStartTs = dayStart.getTime();
  const yestSells = deals.filter(
    (d) => d.kind === 'sell' && d.ts >= dayStartTs - 86_400_000 && d.ts < dayStartTs,
  );
  const yestProfit = yestSells.reduce((s, d) => s + d.profit, 0);
  const profitVsYest =
    yestProfit > 0 ? Math.round(((todayProfit - yestProfit) / yestProfit) * 100) : null;
  const todayBuysCount = today.filter((d) => d.kind === 'buy').length;
  const todaySellsCount = todaySells.length;
  // короткая подпись в одну строку: процент ко вчера, а если сравнить не с чем — счётчик сделок
  const todaySub =
    profitVsYest !== null
      ? t.dashboard.todayVsYesterday(`${profitVsYest >= 0 ? '+' : '−'}${Math.abs(profitVsYest)}`)
      : t.dashboard.dealsTodaySub(todayBuysCount, todaySellsCount);

  const recent = deals.filter((d) => d.kind !== 'other' && d.kind !== 'inventory').slice(0, 6);
  // плавная накрутка ключевых цифр дашборда (уважает reduced-motion и «Плавные анимации»)
  const investedAnim = useCountUp(econ.invested, 450);
  const stockProfitAnim = useCountUp(econ.profit, 450);
  const todayProfitAnim = useCountUp(todayProfit, 450);
  const topMargin = useMemo(
    () =>
      [...items]
        .filter((i) => i.active && i.buy > 0 && i.sell > 0)
        .sort((a, b) => marginPct(b.buy, b.sell, comm) - marginPct(a.buy, a.sell, comm))
        .slice(0, 6),
    [items, comm],
  );

  return (
    <div className="page">
      <div className="stat-grid dash-kpi">
        <Tooltip title={t.dashboard.capital} text={t.dashboard.tipCapital}>
          <div className="tip-fill">
            <StatCard
              clickable={{
                title: t.dashboard.editCapital,
                onOpen: () => {
                  setCapInput(settings.startCapital);
                  setEditCap(true);
                },
              }}
              labelClass="with-icon"
              label={
                <>
                  <Icon name="dash" size={13} /> {t.dashboard.capital}
                  <button
                    className="icon-btn cap-edit"
                    title={t.dashboard.editCapital}
                    aria-label={t.dashboard.editCapital}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCapInput(settings.startCapital);
                      setEditCap(true);
                    }}
                  >
                    <Icon name="edit" size={11} />
                  </button>
                </>
              }
              value={<span className="accent">{moneyCur(useCountUp(capital), cur)}</span>}
              sub={`${t.dashboard.capitalDelta}: ${totalProfit >= 0 ? '+' : ''}${moneyCur(totalProfit, cur)}`}
            />
          </div>
        </Tooltip>
        <Tooltip title={t.dashboard.invested} text={t.dashboard.tipInvested}>
          <div className="tip-fill">
            <StatCard
              clickable={{ title: t.common.openInStock, onOpen: () => go('stock') }}
              labelClass="with-icon"
              label={
                <>
                  <Icon name="warehouse" size={13} /> {t.dashboard.invested}
                </>
              }
              value={moneyCur(investedAnim, cur)}
              sub={t.dashboard.investedSub(units)}
            />
          </div>
        </Tooltip>
        <Tooltip title={t.dashboard.stockProfit} text={t.dashboard.tipExpectedProfit}>
          <div className="tip-fill">
            <StatCard
              clickable={{ title: t.common.openInStock, onOpen: () => go('stock') }}
              labelClass="with-icon"
              label={
                <>
                  <Icon name="trend" size={13} /> {t.dashboard.stockProfit}
                </>
              }
              value={<span className={econ.profit >= 0 ? 'ok' : 'bad'}>{moneyCur(stockProfitAnim, cur)}</span>}
              sub={t.dashboard.expectedSub}
            />
          </div>
        </Tooltip>
        <Tooltip title={t.dashboard.dealsToday} text={t.dashboard.tipTodayProfit}>
          <div className="tip-fill">
            <StatCard
              clickable={{ title: t.common.openInJournal, onOpen: () => go('journal') }}
              labelClass="with-icon"
              label={
                <>
                  <Icon name="book" size={13} /> {t.dashboard.dealsToday}
                </>
              }
              value={moneyCur(todayProfitAnim, cur)}
              sub={todaySub}
            />
          </div>
        </Tooltip>
      </div>

      {capModal.visible && (
        <PromptModal
          closing={capModal.closing}
          title={t.dashboard.editCapital}
          label={t.dashboard.capital}
          value={capInput}
          onChange={setCapInput}
          onOk={saveCap}
          ok2Label={t.dashboard.capFixBtn}
          onOk2={() => {
            const next = Math.max(0, capInput);
            setFixDelta(next - capitalOf(state));
            setCapFixOpen(true);
          }}
          onCancel={() => setEditCap(false)}
          okLabel={t.dashboard.capReplaceBtn}
          cancelLabel={t.common.cancel}
          hint={t.dashboard.capWillBecome + ' ' + moneyCur(capInput, cur)}
        />
      )}

      {capFixOpen && (
        <ConfirmModal
          open
          title={t.dashboard.capFixTitle}
          message={t.dashboard.capFixText(
            moneyCur(capitalOf(state), cur),
            moneyCur(Math.max(0, capInput), cur),
            `${fixDelta >= 0 ? '+' : ''}${moneyCur(fixDelta, cur)}`,
          )}
          confirmLabel={t.dashboard.capFixBtn}
          cancelLabel={t.common.cancel}
          onConfirm={() => {
            const undoDelta = fixDelta;
            dispatch({ type: 'addOther', delta: fixDelta });
            armUndo(
              t.toasts.undoCapital,
              () => {
                dispatch({ type: 'addOther', delta: -undoDelta, note: t.toasts.undoCapital });
              },
              () => {
                dispatch({ type: 'addOther', delta: undoDelta });
              },
            );
            setCapFixOpen(false);
            setEditCap(false);
          }}
          onCancel={() => setCapFixOpen(false)}
        />
      )}

      {capConfirm && (
        <ConfirmModal
          open
          title={t.dashboard.editCapital}
          message={t.dashboard.capResetWarn(deals.length)}
          confirmLabel={t.common.confirm}
          cancelLabel={t.common.cancel}
          onConfirm={() => {
            void backupNow(state);
            const prevDeals = [...deals];
            const prevStart = settings.startCapital;
            const nextStart = Math.max(0, capInput);
            dispatch({ type: 'applyCapital', value: nextStart });
            armUndo(
              t.toasts.undoCapital,
              () => {
                dispatch({ type: 'updateSettings', patch: { startCapital: prevStart } });
                for (const d of [...prevDeals].reverse()) dispatch({ type: 'addDeal', deal: d });
              },
              () => {
                dispatch({ type: 'applyCapital', value: nextStart });
              },
            );
            setCapConfirm(false);
            setEditCap(false);
          }}
          onCancel={() => setCapConfirm(false)}
        />
      )}

      <div className="card">
        <div className="curve-head">
          <div className="card-title">{t.dashboard.curveTitle}</div>
          <PeriodFilter value={period} onChange={setPeriod} />
        </div>
        <LineChart key={period} points={capPoints} currency={cur} height={210} baseline={{ value: settings.startCapital }} />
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
                      {moneyCur(profitPerUnit(i.buy, i.sell, comm), cur)}/{t.dashboard.pcs} · {pct(m)}
                    </span>
                  </div>
                  <div className="mbar">
                    <div
                      className={`mbar-fill tone-bg-${tone}`}
                      style={{ width: '100%', transform: `scaleX(${Math.max(0.03, Math.min(1, m))})` }}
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
                <span className="profit-value">
                  {d.kind === 'buy' ? `−${moneyCur(d.paid, cur)}` : `+${moneyCur(d.got, cur)}`}
                </span>
              </div>
            ))}
          </div>
          <div className="card-title" style={{ marginTop: 16 }}>
            {t.dashboard.trackedTitle}
          </div>
          <div className="tracked-mini mono muted">
            {items.filter((i) => i.active && i.auctionId).length === 0
              ? t.dashboard.trackedEmpty
              : items
                  .filter((i) => i.active && i.auctionId)
                  .map((i) => i.name)
                  .join(' · ')}
          </div>
        </div>
      </div>
    </div>
  );
}

