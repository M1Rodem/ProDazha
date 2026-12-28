import { useMemo, useRef, useState, type ReactElement } from 'react';
import type { Item } from '@/entities/item/model/types';
import type { Deal } from '@/entities/deal/model/types';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { useDialog } from '@/shared/lib/useDialog';
import { avgBuyPrice, itemCostBasis } from '@/shared/lib/calc';
import { moneyCur, moneyCurDecimal } from '@/shared/lib/format';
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

/** Модалка предмета: кривые закупки/продажи, средние цены и вся статистика */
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
  const profitAll = sells.reduce((s, d) => s + d.profit, 0);
  const stock = Math.max(0, item.stock);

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
        <div className="card-head">
          <div className="ii-head">
            <ItemImg
              auctionId={item.auctionId}
              category={item.category}
              name={item.name}
              size={44}
              iconData={item.iconData}
            />
            <div className="card-title">{item.name}</div>
          </div>
          <button className="icon-btn" title={t.common.close} aria-label={t.common.close} onClick={onClose}>
            <Icon name="close" size={14} />
          </button>
        </div>

        <PeriodFilter value={period} onChange={setPeriod} />

        <div className="ii-sec">
          <div className="ii-charts">
            <div className="ii-chart">
              <div className="ii-chart-title">
                <Icon name="cart" size={12} /> {t.itemInfo.buyCurve}
              </div>
              {buyPoints.length >= 2 ? (
                <LineChart key={`b-${period}`} points={buyPoints} currency={cur} height={150} valueLabel={t.buy.thPrice} />
              ) : (
                <div className="spark-empty ii-empty">{t.itemInfo.notBought}</div>
              )}
            </div>
            <div className="ii-chart">
              <div className="ii-chart-title">
                <Icon name="trend" size={12} /> {t.itemInfo.sellCurve}
              </div>
              {sellPoints.length >= 2 ? (
                <LineChart key={`s-${period}`} points={sellPoints} currency={cur} height={150} valueLabel={t.sell.thPrice} />
              ) : (
                <div className="spark-empty ii-empty">{t.itemInfo.notSold}</div>
              )}
            </div>
          </div>
        </div>

        <div className="ii-sec">
          <div className="ii-averages">
            <div className="ii-avg">
              <span className="muted">{t.itemInfo.avgBuy}</span>
              <b className="mono">{avgBuy != null ? moneyCurDecimal(avgBuy, cur) : '—'}</b>
            </div>
          <div className="ii-avg">
            <span className="muted">{t.itemInfo.avgSell}</span>
            <b className="mono">
              {soldQty > 0
                ? moneyCurDecimal(soldNet / soldQty, cur)
                : '—'}
            </b>
          </div>
          <div className="ii-avg">
            <span className="muted">{t.itemInfo.priceNow}</span>
            <b className="mono accent">{moneyCur(item.sell, cur)}</b>
          </div>
          <div className="ii-avg">
            <span className="muted">{t.itemInfo.costNow}</span>
            <b className="mono">{moneyCur(costUnit, cur)}</b>
          </div>
        </div>
        </div>

        <div className="ii-sec ii-stats mono">
          <div>
            {t.itemInfo.bought}: <b>{boughtQty}</b> {t.dashboard.pcs} / {moneyCur(boughtSum, cur)}
          </div>
          <div>
            {t.itemInfo.sold}: <b>{soldQty}</b> {t.dashboard.pcs} / {moneyCur(soldNet, cur)}
          </div>
          <div>
            {t.itemInfo.inStockNow}: <b>{stock}</b>
          </div>
          <div>
            {t.itemInfo.profitAll}:{' '}
            <b className={profitAll >= 0 ? 'accent' : 'bad'}>
              {profitAll >= 0 ? '+' : ''}
              {moneyCur(profitAll, cur)}
            </b>
          </div>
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
