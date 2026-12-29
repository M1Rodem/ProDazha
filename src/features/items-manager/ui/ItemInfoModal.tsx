import { useMemo, useRef, useState, type ReactElement } from 'react';
import type { Item } from '@/entities/item/model/types';
import type { Deal } from '@/entities/deal/model/types';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { useDialog } from '@/shared/lib/useDialog';
import { avgBuyPrice, itemCostBasis } from '@/shared/lib/calc';
import { dt, moneyCur, moneyCurDecimal } from '@/shared/lib/format';
import PeriodFilter, { periodStart, type Period } from '@/shared/ui/PeriodFilter';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';
import LineChart from '@/shared/ui/charts/LineChart';
import './item-info.css';

interface Props {
  item: Item;
  deals: Deal[];
  open: boolean;
  onClose(): void;
  /** «Записать закупку» — фокус на ряд закупки */
  onBuy(): void;
  /** «Продать» — переход на Продажу с этим предметом */
  onSell(): void;
}

/** Модалка предмета: KPI, кривые закупки/продажи, средние цены и последние операции */
export default function ItemInfoModal({ item, deals, open, onClose, onBuy, onSell }: Props): ReactElement {
  const { t } = useI18n();
  const { state } = useApp();
  const cur = state.settings.currency;
  const { visible, closing } = useModalLifecycle(open);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, visible, onClose);
  // период кривых
  const [period, setPeriod] = useState<Period>('all');

  const fmtDate = (ts: number): string => {
    const d0 = new Date(ts);
    return `${String(d0.getDate()).padStart(2, '0')}.${String(d0.getMonth() + 1).padStart(2, '0')}`;
  };

  const mine = useMemo(
    () => deals.filter((d) => (d.itemId ? d.itemId === item.id : d.itemName === item.name)),
    [deals, item.id, item.name],
  );
  const buys = useMemo(() => mine.filter((d) => d.kind === 'buy').slice().reverse(), [mine]);
  const sells = useMemo(() => mine.filter((d) => d.kind === 'sell').slice().reverse(), [mine]);

  const avgBuy = avgBuyPrice(deals, item.id);
  const costUnit = itemCostBasis(item, deals);

  const startTs = periodStart(period);
  const buysF = useMemo(() => buys.filter((d) => startTs === null || d.ts >= startTs), [buys, startTs]);
  const sellsF = useMemo(() => sells.filter((d) => startTs === null || d.ts >= startTs), [sells, startTs]);

  const buyPoints = useMemo(
    () =>
      buysF.map((d) => ({
        value: d.price,
        label: t.journal.dealBuy,
        sub: `${d.qty} ${t.dashboard.pcs} · ${fmtDate(d.ts)}`,
      })),
    [buysF, t],
  );

  const sellPoints = useMemo(
    () =>
      sellsF.map((d) => ({
        value: d.qty > 0 ? d.got / d.qty : 0,
        label: t.journal.dealSell,
        sub: `${d.qty} ${t.dashboard.pcs} · ${fmtDate(d.ts)}`,
      })),
    [sellsF, t],
  );

  const boughtQty = buys.reduce((s, d) => s + d.qty, 0);
  const boughtSum = buys.reduce((s, d) => s + d.paid, 0);
  const soldQty = sells.reduce((s, d) => s + d.qty, 0);
  const soldNet = sells.reduce((s, d) => s + d.got, 0);
  const avgSell = soldQty > 0 ? soldNet / soldQty : null;
  const profitAll = sells.reduce((s, d) => s + d.profit, 0);
  const stock = Math.max(0, item.stock);
  // последние операции по предмету (самые свежие сверху)
  const recentOps = useMemo(
    () => [...mine].sort((a, b) => b.ts - a.ts).slice(0, 12),
    [mine],
  );

  if (!visible) return <></>;

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={onClose}>
      <div
        ref={ref}
        className={`modal modal-wide item-info ${closing ? 'closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-head ii-top">
          <div className="ii-head">
            <ItemImg
              auctionId={item.auctionId}
              category={item.category}
              name={item.name}
              size={46}
              iconData={item.iconData}
            />
            <div className="ii-head-text">
              <div className="card-title">{item.name}</div>
              <div className="ii-chips">
                <span className="chip tone-ok">{t.itemInfo.stockChip(stock)}</span>
                {avgBuy != null && (
                  <span className="ii-chip-muted">
                    {t.itemInfo.avgBuy}:{' '}
                    <b className="mono">{moneyCurDecimal(avgBuy, cur)}</b>
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="ii-head-right">
            <PeriodFilter value={period} onChange={setPeriod} />
            <button className="icon-btn" title={t.common.close} aria-label={t.common.close} onClick={onClose}>
              <Icon name="close" size={14} />
            </button>
          </div>
        </div>

        {/* ключевые цифры по предмету */}
        <div className="ii-kpi">
          <div className="ii-kpi-card">
            <span className="ii-kpi-label">{t.itemInfo.bought}</span>
            <b className="ii-kpi-val mono">{t.itemInfo.qtyPcs(boughtQty)}</b>
            <span className="ii-kpi-sub mono">{moneyCur(boughtSum, cur)}</span>
          </div>
          <div className="ii-kpi-card">
            <span className="ii-kpi-label">{t.itemInfo.sold}</span>
            <b className="ii-kpi-val mono">{t.itemInfo.qtyPcs(soldQty)}</b>
            <span className="ii-kpi-sub mono">{moneyCur(soldNet, cur)}</span>
          </div>
          <div className="ii-kpi-card">
            <span className="ii-kpi-label">{t.itemInfo.inStockNow}</span>
            <b className="ii-kpi-val mono">{t.itemInfo.qtyPcs(stock)}</b>
            <span className="ii-kpi-sub mono accent">{moneyCur(item.sell, cur)}</span>
          </div>
          <div className={`ii-kpi-card ii-kpi-profit ${profitAll < 0 ? 'neg' : ''}`}>
            <span className="ii-kpi-label">{t.itemInfo.profitAll}</span>
            <b className={`ii-kpi-val mono ${profitAll >= 0 ? 'ok' : 'bad'}`}>
              {profitAll >= 0 ? '+' : ''}
              {moneyCur(profitAll, cur)}
            </b>
            <span className="ii-kpi-sub mono">
              {t.itemInfo.costNow}: {moneyCur(costUnit, cur)}
            </span>
          </div>
        </div>

        {/* кривые закупки и продажи */}
        <div className="ii-charts">
          <div className="ii-chart">
            <div className="ii-chart-head">
              <div className="ii-chart-title">
                <Icon name="cart" size={13} /> {t.itemInfo.buyCurve}
              </div>
              <span className="ii-chart-avg mono">
                {t.itemInfo.avgBuy}: {avgBuy != null ? moneyCurDecimal(avgBuy, cur) : '—'}
              </span>
            </div>
            {buyPoints.length >= 2 ? (
              <LineChart key={`b-${period}`} points={buyPoints} currency={cur} height={170} valueLabel={t.buy.thPrice} />
            ) : (
              <div className="spark-empty ii-empty">{t.itemInfo.notBought}</div>
            )}
          </div>
          <div className="ii-chart">
            <div className="ii-chart-head">
              <div className="ii-chart-title">
                <Icon name="trend" size={13} /> {t.itemInfo.sellCurve}
              </div>
              <span className="ii-chart-avg mono">
                {t.itemInfo.avgSell}: {avgSell != null ? moneyCurDecimal(avgSell, cur) : '—'}
              </span>
            </div>
            {sellPoints.length >= 2 ? (
              <LineChart key={`s-${period}`} points={sellPoints} currency={cur} height={170} valueLabel={t.sell.thPrice} />
            ) : (
              <div className="spark-empty ii-empty">{t.itemInfo.notSold}</div>
            )}
          </div>
        </div>

        {/* последние операции по предмету */}
        <div className="ii-recent">
          <div className="ii-recent-head">
            <div className="ii-chart-title">
              <Icon name="book" size={13} /> {t.itemInfo.recentOps}
            </div>
            {recentOps.length > 0 && <span className="hint muted">{recentOps.length}</span>}
          </div>
          {recentOps.length === 0 ? (
            <div className="hint muted ii-recent-empty">{t.itemInfo.recentEmpty}</div>
          ) : (
            <div className="ii-ops-list">
              {recentOps.map((d) => (
                <div className="ii-op-row" key={d.id}>
                  <span className="ii-op-date muted">{dt(d.ts)}</span>
                  <span
                    className={`chip ${
                      d.kind === 'buy' ? 'tone-warn' : d.kind === 'sell' ? 'tone-ok' : ''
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
                  <span className="ii-op-qty mono">
                    {d.qty} {t.dashboard.pcs}
                  </span>
                  <span className="ii-op-price mono muted">
                    {d.kind === 'sell'
                      ? `${moneyCur(d.qty > 0 ? d.got / d.qty : 0, cur)}/${t.sell.pcs}`
                      : d.price > 0
                        ? moneyCur(d.price, cur)
                        : '—'}
                  </span>
                  <span className="ii-op-sum mono">
                    {d.kind === 'sell' && <span className="ok">+{moneyCur(d.got, cur)}</span>}
                    {d.kind === 'buy' && <span className="bad">−{moneyCur(d.paid, cur)}</span>}
                    {d.kind === 'other' && (
                      <span className={d.got > 0 ? 'ok' : 'bad'}>
                        {d.got > 0 ? `+${moneyCur(d.got, cur)}` : `−${moneyCur(d.paid, cur)}`}
                      </span>
                    )}
                    {d.kind === 'inventory' && <span className="muted">—</span>}
                  </span>
                  <span
                    className={`ii-op-profit mono ${
                      d.kind === 'sell' ? (d.profit >= 0 ? 'ok' : 'bad') : 'muted'
                    }`}
                  >
                    {d.kind === 'sell'
                      ? `${d.profit >= 0 ? '+' : ''}${moneyCur(d.profit, cur)}`
                      : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="btn-row ii-actions" style={{ justifyContent: 'flex-end' }}>
          <button
            className="btn"
            onClick={() => {
              onBuy();
              onClose();
            }}
          >
            <Icon name="cart" size={14} /> {t.itemInfo.recordPurchase}
          </button>
          <button
            className="btn btn-accent"
            onClick={() => {
              onSell();
              onClose();
            }}
          >
            <Icon name="sell" size={14} /> {t.itemInfo.sellNow}
          </button>
        </div>
      </div>
    </div>
  );
}
