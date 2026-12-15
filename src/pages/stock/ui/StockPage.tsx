import { useMemo, useState, type ReactElement } from 'react';
import './stock.css';
import { useApp } from '@/entities/app-state';
import { avgBuyPrice, stockEconomics } from '@/shared/lib/calc';
import { money, moneyCur } from '@/shared/lib/format';
import { useI18n } from '@/shared/i18n';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';
import ClickNum from '@/shared/ui/ClickNum';
import ItemInfoModal from '@/features/items-manager/ui/ItemInfoModal';
import { useFocusScroll } from '@/shared/lib/useFocusScroll';
import type { NavFocus } from '@/shared/lib/nav';

interface Props {
  go(tab: string, focus?: NavFocus): void;
  /** подсветить предмет при переходе с другой вкладки (например, с Дашборда) */
  focusItem?: string;
  onFocused?(): void;
}

export default function StockPage({ go, focusItem, onFocused }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;
  const [onlyStocked, setOnlyStocked] = useState(false);
  // модалка предмета: кривые, средние, статистика
  const [infoId, setInfoId] = useState<string | null>(null);
  const infoItem = infoId ? items.find((i) => i.id === infoId) ?? null : null;

  const rows = useMemo(() => {
    return items
      .filter((it) => it.active)
      .map((it) => {
        const avg = avgBuyPrice(deals, it.id) ?? it.buy;
        const stock = Math.max(0, it.stock);
        const invested = avg * stock;
        const netAll = it.sell * (1 - comm) * stock;
        const profit = netAll - invested;
        return { it, avg, stock, invested, netAll, profit };
      })
      .filter((r) => (onlyStocked ? r.stock > 0 : true));
  }, [items, onlyStocked, deals, comm]);

  const econ = useMemo(() => stockEconomics(items, deals, comm), [items, deals, comm]);
  const stockedUnits = items.reduce((s, i) => s + Math.max(0, i.stock), 0);
  const stockedCount = items.filter((i) => i.active && i.stock > 0).length;

  // переход с другой вкладки: скролл к карточке предмета и подсветка.
  // keep: класс не снимаем — снятие вернуло бы cardIn-анимацию и карточка мигнула бы заново
  useFocusScroll({
    focusKey: focusItem,
    onFocused,
    css: (id) => `.stock-card[data-id="${CSS.escape(id)}"]`,
    className: 'flash',
    keep: true,
  });

  return (
    <div className="page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">{t.stock.title}</div>
          <div className="head-controls">
            <button className="btn" onClick={() => setOnlyStocked((v) => !v)}>
              {onlyStocked ? t.stock.showAll : t.stock.onlyStocked}
            </button>
          </div>
        </div>

        <div className="stat-grid kpi">
          <div className="stat mini">
            <div className="stat-label">{t.stock.positionsStocked}</div>
            <div className="stat-value small">
              {stockedCount} / {items.length}
            </div>
          </div>
          <div className="stat mini">
            <div className="stat-label">{t.stock.totalUnits}</div>
            <div className="stat-value small">{stockedUnits}</div>
          </div>
          <div className="stat mini">
            <div className="stat-label">{t.stock.invested}</div>
            <div className="stat-value small">{moneyCur(econ.invested, cur)}</div>
          </div>
          <div className="stat mini">
            <div className="stat-label">{t.stock.expectedProfit}</div>
            <div className="stat-value small accent">
              {moneyCur(econ.profit, cur)}
            </div>
          </div>
        </div>
      </div>

      <div className="price-grid big-cards">
        {rows.map((r) => (
          <div className="card stock-card" key={r.it.id} data-id={r.it.id}>
            <div className="pos-head">
              <ItemImg
                auctionId={r.it.auctionId}
                category={r.it.category}
                name={r.it.name}
                size={48}
                iconData={r.it.iconData}
              />
              <div
                className="pos-name clickable"
                title={t.stock.openInSell}
                onClick={() => go('sell', { sellItem: r.it.id })}
              >
                {r.it.name}
              </div>
              <button
                className="icon-btn"
                title={t.itemInfo.openTitle}
                onClick={() => setInfoId(r.it.id)}
              >
                <Icon name="trend" size={14} />
              </button>
            </div>

            <div className="stock-count-row">
              <span className="stock-count">
                {t.stock.stockLabel}{' '}
                <input
                  className="in mono stock-count-in"
                  type="number"
                  min={0}
                  title={t.stock.editStockHint}
                  value={r.stock === 0 ? '' : r.stock}
                  onChange={(e) =>
                    dispatch({
                      type: 'updateItem',
                      id: r.it.id,
                      patch: { stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) },
                    })
                  }
                />{' '}
                {t.stock.pcs}
              </span>
              <span className="stock-slash">/</span>
              <span className="stock-avg">{t.stock.avgPrice} <ClickNum raw={r.avg}>{money(r.avg)}</ClickNum></span>
            </div>

            <div className="pos-inputs">
              <label className="pos-fld">
                <span>{t.stock.sellPerUnit}</span>
                <input
                  className="in mono"
                  type="number"
                  value={r.it.sell === 0 ? '' : r.it.sell}
                  onChange={(e) =>
                    dispatch({ type: 'updateItem', id: r.it.id, patch: { sell: Math.max(0, Number(e.target.value) || 0) } })
                  }
                />
              </label>
              <label className="pos-fld">
                <span>{t.stock.lotUnits}</span>
                <input
                  className="in mono"
                  type="number"
                  min={1}
                  value={r.it.lotSize}
                  onChange={(e) =>
                    dispatch({
                      type: 'updateItem',
                      id: r.it.id,
                      patch: { lotSize: Math.max(1, Math.floor(Number(e.target.value) || 1)) },
                    })
                  }
                />
              </label>
            </div>

            <div className="stock-econ mono">
              <div className="econ-col">
                <span className="econ-label muted">{t.stock.investedAll} <ClickNum raw={r.invested}>{money(r.invested)}</ClickNum></span>
              </div>
              <div className="econ-col">
                <span className="econ-label muted">{t.stock.netAll} <ClickNum raw={r.netAll}>{money(r.netAll)}</ClickNum></span>
              </div>
            </div>

            <div className="stock-profit">
              <span>{t.stock.expectedProfitRow}</span>
              <ClickNum raw={r.profit}>
                <b className="mono">
                  {r.profit >= 0 ? '+' : ''}
                  {money(r.profit)}
                  {cur !== '—' ? ` ${cur}` : ''}
                </b>
              </ClickNum>
            </div>
          </div>
        ))}
      </div>

      {rows.length === 0 && (
        <div className="card empty">{t.stock.empty}</div>
      )}

      {infoItem && (
        <ItemInfoModal
          item={infoItem}
          deals={deals}
          open
          onClose={() => setInfoId(null)}
          onBuy={() => setInfoId(null)}
          onSell={() => {
            const id = infoItem.id;
            setInfoId(null);
            go('sell', { sellItem: id });
          }}
        />
      )}
    </div>
  );
}
