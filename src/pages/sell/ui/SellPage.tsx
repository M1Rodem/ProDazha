import { useEffect, useState, type ReactElement } from 'react';
import './sell.css';
import { useApp } from '@/entities/app-state';
import { capitalOf } from '@/shared/lib/calc';
import { money, moneyCur, dt, clampNum, curSuffix } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { useI18n } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { Icon } from '@/shared/ui/Icon';
import Select from '@/shared/ui/Select';
import { SELL_CHANNEL_KEY } from '@/shared/lib/storage-keys';
import type { NavFocus } from '@/shared/lib/nav';

const QTY_PRESETS = [1, 2, 25, 50, 100, 500];

interface Props {
  go(tab: string, focus?: NavFocus): void;
  /** выбрать позицию при переходе с другой вкладки (например, со Склада) */
  focusItem?: string;
  onFocused?(): void;
}

export default function SellPage({ go, focusItem, onFocused }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  const sellable = items.filter((it) => it.active);
  const [idx, setIdx] = useState(0);
  const [qty, setQty] = useState(0);
  // канал сделки: на аукционе (комиссия из настроек) или напрямую (без комиссии)
  const [channel, setChannel] = useState<'auction' | 'direct'>(() => {
    try {
      const v = localStorage.getItem(SELL_CHANNEL_KEY);
      return v === 'direct' ? 'direct' : 'auction';
    } catch {
      return 'auction';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(SELL_CHANNEL_KEY, channel);
    } catch {
      // хранилище недоступно — запоминаем только в сессии
    }
  }, [channel]);
  // «получил за сделку» — фактическая сумма за всё проданное кол-во
  const [received, setReceived] = useState(0);
  const [receivedAuto, setReceivedAuto] = useState(true);

  const item = sellable[idx];
  const capital = capitalOf(state);
  const lotSize = item && item.lotSize > 0 ? item.lotSize : 1;

  // себестоимость — от прайса закупки: предсказуемые числа без «смешанных» средних
  const costUnit = item ? item.buy : 0;
  const qtyCapped = item ? Math.min(Math.max(0, qty), item.stock) : 0;
  const blocked = item ? qty > item.stock : false;
  const commRate = channel === 'auction' ? comm : 0;
  const commission = received * commRate;
  const net = received - commission;
  const cost = costUnit * qtyCapped;
  const profit = net - cost;
  const capitalAfter = capital + net;
  const unit = qtyCapped > 0 ? received / qtyCapped : 0;
  const breakEvenUnit = item ? costUnit / (commRate < 1 ? 1 - commRate : 1) : 0;

  // если выбранный предмет исчез (удалён/деактивирован) — сброс на первый доступный
  useEffect(() => {
    if (idx >= sellable.length && sellable.length > 0) {
      setIdx(0);
      setQty(0);
      setReceived(0);
      setReceivedAuto(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, sellable.length]);

  // переход с другой вкладки (например, со Склада): выбрать нужную позицию
  useEffect(() => {
    if (!focusItem) return;
    const i = sellable.findIndex((x) => x.id === focusItem);
    if (i >= 0) pick(i);
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusItem]);

  // смена кол-ва автозаполняет «получил» из цены прайса, пока поле не тронуто вручную
  function setQtyAuto(q: number): void {
    setQty(q);
    if (receivedAuto && item) setReceived(item.sell * q);
  }

  function pick(idx: number): void {
    setIdx(idx);
    setQty(0);
    setReceived(0);
    setReceivedAuto(true);
  }

  function doSell(): void {
    if (!item || qtyCapped <= 0 || received <= 0) return;
    dispatch({
      type: 'sell',
      itemId: item.id,
      qty: qtyCapped,
      price: received / qtyCapped,
      channel,
    });
    toast(t.toasts.sold(qtyCapped, moneyCur(net, cur), money(profit)));
    setQty(0);
    setReceived(0);
    setReceivedAuto(true);
  }

  const sales = deals.filter((d) => d.kind === 'sell').slice(0, 6);

  return (
    <div className="page">
      <div className="calc-grid">
        <div className="card">
          <div className="card-title">{t.sell.title}</div>

          {/* канал сделки: аукцион (с комиссией) или прямая (без) */}
          <div className="seg channel-seg">
            <button
              className={`btn seg-btn ${channel === 'auction' ? 'active' : ''}`}
              onClick={() => setChannel('auction')}
            >
              <Icon name="globe" size={14} /> {t.sell.channelAuction}
            </button>
            <button
              className={`btn seg-btn ${channel === 'direct' ? 'active' : ''}`}
              onClick={() => setChannel('direct')}
            >
              <Icon name="tag" size={14} /> {t.sell.channelDirect}
            </button>
          </div>

          <div className="fld">
            <span>
              {t.sell.position}
              {receivedAuto && received > 0 && <span className="chip tone-ok auto-chip">авто</span>}
            </span>
            <Select
              value={item?.id ?? ''}
              searchable
              searchPlaceholder={t.sell.searchPos}
              options={
                sellable.length > 0
                  ? sellable.map((it) => ({ value: it.id, label: t.sell.optionStock(it.name, it.stock) }))
                  : [{ value: '', label: t.sell.noPositions }]
              }
              onChange={(id) => pick(sellable.findIndex((x) => x.id === id))}
            />
          </div>

          <div className="fld">
            <span>
              {t.sell.qty} {blocked && <b className="bad">{t.sell.qtyOver}</b>}
            </span>
            <div className="qty-line">
              <input
                className="in mono qty-input"
                type="number"
                min={0}
                placeholder="0"
                value={qty === 0 ? '' : qty}
                onChange={(e) => setQtyAuto(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              />
              {item && lotSize > 1 && (
                <button
                  className={`btn chip-btn qchip ${qty === lotSize ? 'active' : ''}`}
                  onClick={() => setQtyAuto(lotSize)}
                >
                  1 лот
                </button>
              )}
              {item && lotSize > 1 && (
                <button
                  className={`btn chip-btn qchip ${qty === lotSize * 2 ? 'active' : ''}`}
                  onClick={() => setQtyAuto(lotSize * 2)}
                >
                  2 лота
                </button>
              )}
              {QTY_PRESETS.map((q) => (
                <button
                  key={q}
                  className={`btn chip-btn qchip ${qty === q ? 'active' : ''}`}
                  onClick={() => setQtyAuto(q)}
                >
                  {q}
                  {t.sell.pcs}
                </button>
              ))}
              <button
                className={`btn chip-btn qchip ${item != null && qty === item.stock && item.stock > 0 ? 'active' : ''}`}
                disabled={!item || item.stock <= 0}
                onClick={() => setQtyAuto(item?.stock ?? 0)}
              >
                {t.sell.allStock}
              </button>
            </div>
          </div>

          <div className="fld">
            <span>{t.sell.receivedLabel}</span>
            <input
              className="in mono"
              type="number"
              min={0}
              value={received === 0 ? '' : received}
              onChange={(e) => {
                setReceived(Math.max(0, Number(e.target.value) || 0));
                setReceivedAuto(false);
              }}
            />
            <em className="hint">
              {t.sell.receivedPerUnit(`${money(unit)}${curSuffix(cur)}`, t.sell.pcs)}
            </em>
            {item && item.buy > 0 && qtyCapped > 0 && (
              <em className="hint accent">
                {t.sell.breakEvenHint(money(breakEvenUnit * qtyCapped), money(breakEvenUnit))}
              </em>
            )}
          </div>

          {channel === 'auction' && (
            <div className="fld">
              <span>{t.sell.commissionField}</span>
              <input
                className="in mono"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={Math.round(comm * 1000) / 10 || ''}
                onChange={(e) =>
                  dispatch({
                    type: 'updateSettings',
                    patch: { commission: clampNum(Number(e.target.value) / 100, 0, 0.5) },
                  })
                }
              />
              <em className="hint">
                {t.sell.commissionHint(moneyCur(unit * commRate, cur), t.sell.pcs)}
              </em>
            </div>
          )}
          {channel === 'direct' && (
            <em className="hint muted">{t.sell.directHint}</em>
          )}

          {blocked && (
            <div className="note bad-note">
              <Icon name="warn" size={15} />
              <span>{t.sell.overStock(item?.stock ?? 0)}</span>
            </div>
          )}
        </div>

        <div className="card result">
          <div className="card-title">{t.sell.resultTitle}</div>
          <div className="res-row">
            <span>{t.sell.buyerPays}</span>
            <b className="mono">{moneyCur(received, cur)}</b>
          </div>
          {channel === 'auction' && (
            <div className="res-row">
              <span>{t.sell.commission(Math.round(comm * 100))}</span>
              <b className="bad mono">−{moneyCur(commission, cur)}</b>
            </div>
          )}
          <div className="res-row">
            <span>{t.sell.net}</span>
            <b className="mono">{moneyCur(net, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.cost}</span>
            <b className="mono">{moneyCur(cost, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.capitalAfter}</span>
            <b className="mono">{moneyCur(capitalAfter, cur)}</b>
          </div>
          <div className="res-row profit-row">
            <span>{t.sell.profit}</span>
            <b className={`mono ${profit >= 0 ? 'accent' : 'bad'}`}>
              {profit >= 0 ? '+' : ''}
              {moneyCur(useCountUp(profit), cur)}
            </b>
          </div>

          <button
            className="btn btn-accent wide-btn"
            disabled={qtyCapped <= 0 || received <= 0 || blocked}
            onClick={doSell}
          >
            <Icon name="tag" size={15} /> {t.sell.record}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-title">{t.sell.recentTitle}</div>
        {sales.length === 0 ? (
          <div className="empty">{t.sell.recentEmpty}</div>
        ) : (
          <>
            <div className="tbl-wrap scroll-y">
              <table className="tbl zebra">
                <thead>
                  <tr>
                    <th>{t.sell.thDate}</th>
                    <th>{t.sell.thChannel}</th>
                    <th>{t.sell.thItem}</th>
                    <th>{t.sell.thQty}</th>
                    <th>{t.sell.thPrice}</th>
                    <th>{t.sell.thNet}</th>
                    <th>{t.sell.thProfit}</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((d) => (
                    <tr
                      key={d.id}
                      data-deal-id={d.id}
                      className="row-link"
                      title={t.common.openInJournal}
                      onClick={() => go('journal', { deal: d.id })}
                    >
                      <td className="muted">{dt(d.ts)}</td>
                      <td>
                        <span className={`chip ${d.channel === 'direct' ? 'tone-ok' : 'tone-warn'}`}>
                          {d.channel === 'direct' ? t.sell.channelDirect : t.sell.channelAuction}
                        </span>
                      </td>
                      <td>{d.itemName}</td>
                      <td className="mono num">
                        {d.qty} {t.sell.pcs}
                      </td>
                      <td className="mono num">{moneyCur(d.price, cur)}</td>
                      <td className="mono num">{d.got > 0 ? moneyCur(d.got, cur) : '—'}</td>
                      <td className="mono num accent">
                        {d.profit >= 0 ? '+' : ''}
                        {moneyCur(d.profit, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
