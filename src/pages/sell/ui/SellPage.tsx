import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import './sell.css';
import { useApp } from '@/entities/app-state';
import { avgBuyPrice, capitalOf } from '@/shared/lib/calc';
import { money, moneyCur, moneyDecimal, dt, uid, curSuffix } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { useI18n } from '@/shared/i18n';
import { useCountUp } from '@/shared/lib/useCountUp';
import { Icon } from '@/shared/ui/Icon';
import Select from '@/shared/ui/Select';
import MoneyInput from '@/shared/ui/MoneyInput';
import Tooltip from '@/shared/ui/Tooltip';
import { SELL_CHANNEL_KEY } from '@/shared/lib/storage-keys';
import { armUndo } from '@/shared/lib/undo';
import type { NavFocus } from '@/shared/lib/nav';
import type { Deal, DealChannel } from '@/entities/deal/model/types';
import type { SellDraft } from '@/entities/app-state/model/state';

const QTY_PRESETS = [1, 5, 10, 25, 50];

/** Подсказка с плавным появлением и исчезновением: остаётся в DOM до конца анимации. */
function AnimatedHint({
  show,
  tip,
  className,
  children,
}: {
  show: boolean;
  tip?: string;
  className: string;
  children: ReactNode;
}): ReactElement | null {
  const [stage, setStage] = useState<'in' | 'out' | 'hidden'>(show ? 'in' : 'hidden');
  const lastContent = useRef<ReactNode>(children);
  useEffect(() => {
    if (show) {
      setStage('in');
      return;
    }
    setStage((s) => (s === 'hidden' ? 'hidden' : 'out'));
    const id = window.setTimeout(() => setStage('hidden'), 230);
    return () => window.clearTimeout(id);
  }, [show]);
  if (show) lastContent.current = children;
  if (stage === 'hidden') return null;
  const em = (
    <em className={`${className} ${stage === 'out' ? 'hint-out' : 'hint-anim'}`}>
      {show ? children : lastContent.current}
    </em>
  );
  return tip ? <Tooltip text={tip}>{em}</Tooltip> : em;
}

interface Props {
  go(tab: string, focus?: NavFocus): void;
  /** выбрать позицию при переходе с другой вкладки (например, со Склада) */
  focusItem?: string;
  onFocused?(): void;
}

export default function SellPage({ go, focusItem, onFocused }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items, deals, settings, draft } = state;
  const cur = settings.currency;
  const comm = settings.commission;

  const sellable = useMemo(() => items.filter((it) => it.active), [items]);
  const sell = draft.sell;
  const item = sellable.find((i) => i.id === sell?.itemId) ?? null;
  // ставка по умолчанию для новой сделки — комиссия прошлой продажи НА АУКЦИОНЕ (прямая = 0%)
  const defaultCommission = useMemo(() => {
    const last = deals.find(
      (d) => d.kind === 'sell' && (d.channel ?? 'auction') === 'auction',
    );
    return last?.commission ?? comm;
  }, [deals, comm]);

  // черновик формы живёт в состоянии: позиция, кол-во, сумма, канал и комиссия не теряются
  useEffect(() => {
    if (sell) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(SELL_CHANNEL_KEY);
    } catch {
      saved = null;
    }
    dispatch({
      type: 'setSellDraft',
      draft: {
        itemId: sellable[0]?.id ?? '',
        qty: 0,
        amount: 0,
        channel: saved === 'direct' ? 'direct' : 'auction',
        commission: defaultCommission,
        mode: 'net',
        basis: 'total',
        amountAuto: true,
      },
    });
  }, [sell, sellable, dispatch, defaultCommission]);

  function patchSell(patch: Partial<SellDraft>): void {
    dispatch({
      type: 'setSellDraft',
      draft: {
        itemId: item?.id ?? '',
        qty: 0,
        amount: 0,
        channel: 'auction',
        commission: defaultCommission,
        mode: 'net',
        basis: 'total',
        amountAuto: true,
        ...(sell ?? {}),
        ...patch,
      },
    });
  }

  // выбранная позиция исчезла из прайса — переключаемся на первую доступную
  useEffect(() => {
    if (sell && sell.itemId && sellable.length > 0 && !sellable.some((x) => x.id === sell.itemId)) {
      patchSell({ itemId: sellable[0].id, qty: 0, amount: 0, amountAuto: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellable, sell]);

  // переход с другой вкладки (например, со Склада): выбрать нужную позицию
  useEffect(() => {
    if (!focusItem) return;
    if (!sellable.some((x) => x.id === focusItem)) return;
    patchSell({ itemId: focusItem, qty: 0, amount: 0, amountAuto: true });
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusItem]);

  const qty = sell?.qty ?? 0;
  const basis = sell?.basis ?? 'total';
  const mode = sell?.mode ?? 'net';
  const channel: DealChannel = sell?.channel ?? 'auction';
  // ставка комиссии этой сделки: у прямой сделки её нет
  const rate = channel === 'auction' ? Math.min(1, Math.max(0, sell?.commission ?? comm)) : 0;
  const amount = sell?.amount ?? 0;
  const amountAuto = sell?.amountAuto ?? true;

  // сумма может означать «за сделку» или «за штуку» и «чистыми» или «платит покупатель»
  const base = basis === 'unit' ? amount * qty : amount;
  const net = mode === 'gross' ? base * (1 - rate) : base;
  const gross = mode === 'gross' ? base : rate < 1 ? base / (1 - rate) : base;
  const commissionValue = gross - net;

  const costUnit = item ? avgBuyPrice(deals, item.id) ?? item.buy : 0;
  // транзитная продажа: себестоимость только за единицы, которые реально были на складе
  const costQty = item ? Math.min(qty, Math.max(0, item.stock)) : 0;
  const cost = costUnit * costQty;
  const profit = net - cost;
  const capital = capitalOf(state);
  const capitalAfter = capital + net;
  const unit = qty > 0 ? net / qty : 0;
  const overStock = item !== null && qty > item.stock;
  const lastSale = useMemo(
    () => deals.find((d) => d.kind === 'sell' && d.itemId === item?.id),
    [deals, item?.id],
  );

  /** авто-сумма из цены Склада (item.sell): учитывает ставку, режим и «за шт / за сделку» */
  function autoAmount(q: number, cm: number): number {
    if (!item || q <= 0) return 0;
    const unit = mode === 'net' ? item.sell * (1 - cm) : item.sell;
    const total = basis === 'unit' ? unit : unit * q;
    return Math.round(total * 100) / 100;
  }

  /** кол-во: если сумму не правили вручную — подтягиваем её из цены Склада */
  function setQty(v: number): void {
    if (amountAuto && item) patchSell({ qty: v, amount: autoAmount(v, rate) });
    else patchSell({ qty: v });
  }

  /** смена канала: при авто-сумме пересчитываем её под новую ставку */
  function switchChannel(next: DealChannel): void {
    if (next === channel) return;
    if (next === 'direct') {
      patchSell({
        channel: 'direct',
        ...(amountAuto && item ? { amount: autoAmount(qty, 0) } : {}),
      });
    } else {
      const nextRate = rate || comm;
      patchSell({
        channel: 'auction',
        commission: nextRate,
        ...(amountAuto && item ? { amount: autoAmount(qty, nextRate) } : {}),
      });
    }
  }

  /** «Очистить»: сбросить позицию, кол-во и сумму */
  function clearDraft(): void {
    patchSell({ itemId: '', qty: 0, amount: 0, amountAuto: true });
  }

  /** смена смысла суммы без изменения итога «чистыми» */
  function switchMode(next: 'net' | 'gross'): void {
    if (next === mode) return;
    const value = next === 'net' ? net : gross;
    const per = basis === 'unit' && qty > 0 ? value / qty : value;
    patchSell({ mode: next, amount: Math.round(per * 100) / 100 });
  }

  function repeatLast(): void {
    if (!item || !lastSale) return;
    patchSell({
      qty: lastSale.qty,
      amount: lastSale.got,
      mode: 'net',
      basis: 'total',
      channel: lastSale.channel,
      commission: lastSale.commission ?? (lastSale.channel === 'auction' ? comm : 0),
      amountAuto: false,
    });
  }

  /** подставить сумму по цене Склада (как авто-подстановка) */
  function fillByPrice(): void {
    if (!item || qty <= 0) return;
    patchSell({ amount: autoAmount(qty, rate), amountAuto: true });
  }

  function doSell(): void {
    if (submittingRef.current) return;
    if (!item || qty <= 0 || net <= 0) return;
    submittingRef.current = true;
    window.setTimeout(() => {
      submittingRef.current = false;
    }, 400);
    const deal: Deal = {
      id: uid(),
      ts: Date.now(),
      kind: 'sell',
      channel,
      itemId: item.id,
      itemName: item.name,
      qty,
      price: qty > 0 ? gross / qty : 0,
      paid: cost,
      got: net,
      profit,
      commission: rate,
      costUnit,
      stockDelta: costQty === 0 ? 0 : -costQty,
    };
    const prevStock = item.stock;
    dispatch({ type: 'addDeal', deal });
    // транзитная продажа: остаток не уходит в минус
    dispatch({
      type: 'updateItem',
      id: item.id,
      patch: { stock: Math.max(0, prevStock - costQty) },
    });
    const undo = (): void => {
      // removeDeal сам вернёт на склад проданные единицы (по stockDelta)
      dispatch({ type: 'removeDeal', id: deal.id });
    };
    const redo = (): void => {
      dispatch({ type: 'addDeal', deal });
      dispatch({
        type: 'updateItem',
        id: deal.itemId ?? '',
        patch: { stock: Math.max(0, prevStock - costQty) },
      });
    };
    const undoThis = armUndo(t.toasts.undoSell, undo, redo);
    toast(t.toasts.sold(qty, moneyCur(net, cur), money(profit)), 5200, {
      label: t.toasts.undoAction,
      run: undoThis,
    });
    patchSell({ qty: 0, amount: 0, amountAuto: true });
    setSuccess(true);
    window.setTimeout(() => setSuccess(false), 700);
  }

  // Ctrl+Enter — записать продажу текущей позиции
  const disabled = !item || qty <= 0 || net <= 0;
  const disabledReason = !item
    ? t.sell.needPosition
    : qty <= 0
      ? t.sell.needQty
      : t.sell.needAmount;
  // успешная запись: короткий зелёный пульс «Итого» и морф кнопки в галочку
  const [success, setSuccess] = useState(false);
  // при переходе в disabled (после сброса формы) — однократный мягкий «шейк» кнопки
  const [shakeTick, setShakeTick] = useState(0);
  const wasDisabled = useRef(true);
  useEffect(() => {
    if (disabled && !wasDisabled.current) setShakeTick((v) => v + 1);
    wasDisabled.current = disabled;
  }, [disabled]);
  const submittingRef = useRef(false);
  const submitRef = useRef<() => void>(() => {});
  submitRef.current = () => {
    if (!disabled) doSell();
  };
  useEffect(() => {
    const onSubmit = (): void => submitRef.current();
    window.addEventListener('app-submit', onSubmit);
    return () => window.removeEventListener('app-submit', onSubmit);
  }, []);

  const sales = deals.filter((d) => d.kind === 'sell').slice(0, 5);

  // «Итого»: все суммы плавно накручиваются при изменении ввода, не только прибыль
  const grossAnim = useCountUp(gross, 220);
  const commissionAnim = useCountUp(commissionValue, 220);
  const netAnim = useCountUp(net, 220);
  const costAnim = useCountUp(cost, 220);
  const capitalAnim = useCountUp(capitalAfter, 220);
  const profitAnim = useCountUp(profit, 220);

  return (
    <div className="page">
      <div className="calc-grid">
        <div className="card sell-form">
          {/* канал сделки (аукцион/прямая) + очистка формы справа */}
          <div className="sell-channel-row">
            <div className="seg channel-seg">
              <Tooltip title={t.sell.channelAuction} text={t.sell.tipAuction}>
                <button
                  className={`btn seg-btn ${channel === 'auction' ? 'active' : ''}`}
                  onClick={() => switchChannel('auction')}
                >
                  <Icon name="globe" size={14} /> {t.sell.channelAuction}
                </button>
              </Tooltip>
              <Tooltip title={t.sell.channelDirect} text={t.sell.tipDirect}>
                <button
                  className={`btn seg-btn ${channel === 'direct' ? 'active' : ''}`}
                  onClick={() => switchChannel('direct')}
                >
                  <Icon name="tag" size={14} /> {t.sell.channelDirect}
                </button>
              </Tooltip>
            </div>
            <button
              type="button"
              className="btn sell-clear-btn"
              disabled={!item && qty <= 0 && amount <= 0}
              onClick={clearDraft}
            >
              <Icon name="trash" size={14} /> {t.sell.clear}
            </button>
          </div>

          <div className="fld">
            <span>{t.sell.position}</span>
            <Select
              value={item?.id ?? ''}
              searchable
              searchPlaceholder={t.sell.searchPos}
              options={
                sellable.length > 0
                  ? [
                      { value: '', label: t.sell.choosePosition },
                      ...sellable.map((it) => ({ value: it.id, label: t.sell.optionStock(it.name, it.stock) })),
                    ]
                  : [{ value: '', label: t.sell.noPositions }]
              }
              onChange={(id) => patchSell({ itemId: id, qty: 0, amount: 0, amountAuto: true })}
            />
          </div>

          <div className="fld">
            <span>
              {t.sell.qty}
              {overStock && <b className="warn-inline"> · {t.sell.qtyOver}</b>}
            </span>
            <div className="qty-line">
              <MoneyInput
                className="qty-input"
                value={qty}
                onChange={setQty}
                min={0}
                max={999999}
                placeholder="0"
                compact
              />
              {QTY_PRESETS.map((q) => (
                <button
                  key={q}
                  className={`btn chip-btn qchip ${qty === q ? 'active' : ''}`}
                  onClick={() => setQty(q)}
                >
                  {q}
                  {t.sell.pcs}
                </button>
              ))}
              <button
                className={`btn chip-btn qchip ${item != null && qty === item.stock && item.stock > 0 ? 'active' : ''}`}
                disabled={!item || item.stock <= 0}
                onClick={() => setQty(item?.stock ?? 0)}
              >
                {t.sell.allStock}
              </button>
            </div>
            <AnimatedHint show={overStock} className="hint warn-inline">
              {t.sell.overStockTransit(item?.stock ?? 0)}
            </AnimatedHint>
          </div>

          <div className="fld">
            <span>{t.sell.amountLabel}</span>
            <div className="seg mode-seg">
              <Tooltip title={t.sell.modeNet} text={t.sell.tipModeNet}>
                <button
                  className={`btn seg-btn ${mode === 'net' ? 'active' : ''}`}
                  onClick={() => switchMode('net')}
                >
                  {t.sell.modeNet}
                </button>
              </Tooltip>
              <Tooltip title={t.sell.modeGross} text={t.sell.tipModeGross}>
                <button
                  className={`btn seg-btn ${mode === 'gross' ? 'active' : ''}`}
                  onClick={() => switchMode('gross')}
                >
                  {t.sell.modeGross}
                </button>
              </Tooltip>
              <span className="mode-sep" />
              <Tooltip title={t.sell.basisTotal} text={t.sell.tipBasisTotal}>
                <button
                  className={`btn seg-btn ${basis === 'total' ? 'active' : ''}`}
                  onClick={() => {
                    if (basis === 'total') return;
                    patchSell({
                      basis: 'total',
                      amount: qty > 0 ? Math.round(amount * qty * 100) / 100 : amount,
                    });
                  }}
                >
                  {t.sell.basisTotal}
                </button>
              </Tooltip>
              <Tooltip title={t.sell.basisUnit} text={t.sell.tipBasisUnit}>
                <button
                  className={`btn seg-btn ${basis === 'unit' ? 'active' : ''}`}
                  onClick={() => {
                    if (basis === 'unit') return;
                    patchSell({
                      basis: 'unit',
                      amount: qty > 0 ? Math.round((amount / qty) * 100) / 100 : amount,
                    });
                  }}
                >
                  {t.sell.basisUnit}
                </button>
              </Tooltip>
            </div>
            <MoneyInput
              value={amount}
              onChange={(v) => patchSell({ amount: v, amountAuto: false })}
              min={0}
              placeholder={basis === 'unit' ? t.sell.amountUnitPh : t.sell.amountPh}
            />
            <em className="hint">
              {t.sell.receivedPerUnit(`${moneyDecimal(unit)}${curSuffix(cur)}`, t.sell.pcs)}
            </em>
            {amountAuto && item && item.sell > 0 && (
              <em className="hint muted">{t.sell.autoFromStock(moneyCur(item.sell, cur))}</em>
            )}
            <AnimatedHint
              show={Boolean(item && item.buy > 0 && qty > 0)}
              tip={t.sell.tipBreakEven}
              className="hint accent"
            >
              {t.sell.breakEvenHint(moneyDecimal(cost), moneyDecimal(costUnit))}
            </AnimatedHint>
            <div className="sell-quick">
              <Tooltip title={t.sell.repeatLast} text={t.sell.tipRepeat}>
                <button className="btn chip-btn" disabled={!lastSale} onClick={repeatLast}>
                  <Icon name="swap" size={12} /> {t.sell.repeatLast}
                </button>
              </Tooltip>
              <Tooltip title={t.sell.fillByPrice} text={t.sell.tipFillPrice}>
                <button className="btn chip-btn" disabled={!item || qty <= 0} onClick={fillByPrice}>
                  {t.sell.fillByPrice}
                </button>
              </Tooltip>
            </div>
          </div>

          {/* комиссия этой сделки: плавное появление/скрытие при смене канала */}
          <div className="sell-extra">
            <div
              className={`sell-extra-item ${channel === 'auction' ? 'open' : ''}`}
              aria-hidden={channel !== 'auction'}
              inert={channel !== 'auction'}
            >
              <div className="sell-extra-clip">
                <div className="fld sell-comm-fld">
                  <Tooltip title={t.sell.commissionDeal} text={t.sell.tipCommission}>
                    <span>{t.sell.commissionDeal}</span>
                  </Tooltip>
                  <MoneyInput
                    value={Math.round(rate * 1000) / 10}
                    onChange={(v) => {
                      const c = Math.min(0.5, Math.max(0, v / 100));
                      patchSell({
                        commission: c,
                        ...(amountAuto && item ? { amount: autoAmount(qty, c) } : {}),
                      });
                    }}
                    integer={false}
                    min={0}
                    max={50}
                    suffix="%"
                  />
                  <em className="hint muted">
                    {t.sell.commissionDealHint(Math.round(defaultCommission * 1000) / 10)}
                  </em>
                </div>
              </div>
            </div>
            <div
              className={`sell-extra-item ${channel === 'direct' ? 'open' : ''}`}
              aria-hidden={channel !== 'direct'}
              inert={channel !== 'direct'}
            >
              <div className="sell-extra-clip">
                <em className="hint muted sell-direct-hint">{t.sell.directHint}</em>
              </div>
            </div>
          </div>
        </div>

        <div className={`card result ${success ? 'success' : ''}`}>
          <div className="card-title">{t.sell.resultTitle}</div>
          <div className="res-row">
            <span>{t.sell.buyerPays}</span>
            <b className="mono">{moneyCur(grossAnim, cur)}</b>
          </div>
          <div
            className={`res-comm ${channel === 'auction' ? 'open' : ''}`}
            aria-hidden={channel !== 'auction'}
          >
            <div className="res-comm-clip">
              <div className="res-row">
                <span>{t.sell.commission(Math.round(rate * 100))}</span>
                <b className="bad mono">−{moneyCur(commissionAnim, cur)}</b>
              </div>
            </div>
          </div>
          <div className="res-row">
            <span>{t.sell.net}</span>
            <b className="mono">{moneyCur(netAnim, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.cost}</span>
            <b className="mono">{moneyCur(costAnim, cur)}</b>
          </div>
          <div className="res-row">
            <span>{t.sell.capitalAfter}</span>
            <b className="mono">{moneyCur(capitalAnim, cur)}</b>
          </div>
          <div className="res-row profit-row">
            <span>{t.sell.profit}</span>
            <b className={`mono ${profit >= 0 ? 'ok' : 'bad'}`}>
              {profit >= 0 ? '+' : ''}
              {moneyCur(profitAnim, cur)}
            </b>
          </div>
          {success ? (
            <button className="btn btn-accent wide-btn sold-done" disabled>
              <Icon name="check" size={15} /> {t.sell.record}
            </button>
          ) : disabled ? (
            <Tooltip key={`dis-${shakeTick}`} title={t.sell.record} text={disabledReason}>
              <button className={`btn btn-accent wide-btn ${shakeTick > 0 ? 'shake' : ''}`} disabled>
                <Icon name="sell" size={15} /> {t.sell.record}
              </button>
            </Tooltip>
          ) : (
            <button className="btn btn-accent wide-btn" onClick={doSell}>
              <Icon name="sell" size={15} /> {t.sell.record}
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">{t.sell.recentTitle}</div>
          <button className="btn" onClick={() => go('journal')}>
            <Icon name="book" size={14} /> {t.common.openInJournal}
          </button>
        </div>
        {sales.length === 0 ? (
          <div className="empty">{t.sell.recentEmpty}</div>
        ) : (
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
        )}
      </div>
    </div>
  );
}
