import { useRef, useState, type ReactElement } from 'react';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { useDialog } from '@/shared/lib/useDialog';
import MoneyInput from '@/shared/ui/MoneyInput';
import { moneyCur } from '@/shared/lib/format';
import { armUndo } from '@/shared/lib/undo';
import type { Deal } from '@/entities/deal/model/types';

interface Props {
  deal: Deal;
  onClose(): void;
}

/** Правка операции: кол-во, цена, «получил чистыми», комментарий.
 *  Изменение кол-ва сдвигает остаток на складе ровно на разницу. */
export default function DealEditModal({ deal, onClose }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const cur = state.settings.currency;
  const [qty, setQty] = useState(deal.qty);
  const [price, setPrice] = useState(deal.price);
  const [got, setGot] = useState(deal.got);
  const [note, setNote] = useState(deal.note ?? '');
  // «Получил» пересчитывается при смене кол-ва/цены, пока его не поправили вручную
  const [gotTouched, setGotTouched] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, onClose);

  const isSell = deal.kind === 'sell';
  const comm = deal.commission ?? (deal.channel === 'auction' ? state.settings.commission : 0);
  const recalcGot = (q: number, p: number): number =>
    Math.round(q * p * (1 - comm) * 100) / 100;
  const changeQty = (v: number): void => {
    setQty(v);
    if (isSell && !gotTouched) setGot(recalcGot(v, price));
  };
  const changePrice = (v: number): void => {
    setPrice(v);
    if (isSell && !gotTouched) setGot(recalcGot(qty, v));
  };
  const unitCost = deal.qty > 0 ? deal.paid / deal.qty : price;
  const paid = isSell ? unitCost * qty : deal.kind === 'buy' ? price * qty : 0;
  const profit = isSell ? got - paid : 0;

  function save(): void {
    const before = { qty: deal.qty, price: deal.price, got: deal.got, note: deal.note };
    const after = { qty, price, got: isSell ? got : deal.got, note: note.trim() || undefined };
    dispatch({
      type: 'updateDeal',
      id: deal.id,
      patch: after,
    });
    armUndo(
      t.toasts.undoEdit,
      () => {
        dispatch({ type: 'updateDeal', id: deal.id, patch: before });
      },
      () => {
        dispatch({ type: 'updateDeal', id: deal.id, patch: after });
      },
    );
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        ref={ref}
        className="modal"
        style={{ width: 'min(480px, calc(100vw - 48px))' }}
        role="dialog"
        aria-modal="true"
        aria-label={t.journal.editDeal}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-title">{t.journal.editDeal}</div>
        <div className="hint muted" style={{ marginBottom: 12 }}>
          {deal.kind === 'inventory' ? t.journal.inventoryName : deal.itemName}
          {' · '}
          {deal.kind === 'buy'
            ? t.journal.dealBuy
            : isSell
              ? t.journal.dealSell
              : t.journal.other}
        </div>

        <label className="fld">
          <span>{t.journal.editQty}</span>
          <MoneyInput
            value={qty}
            onChange={changeQty}
            min={deal.kind === 'inventory' ? -999999 : 1}
            max={999999}
            disabled={deal.kind === 'other'}
          />
        </label>

        {deal.kind !== 'other' && deal.kind !== 'inventory' && (
          <label className="fld">
            <span>{t.journal.editPrice}</span>
            <MoneyInput value={price} onChange={changePrice} min={0} integer={false} />
          </label>
        )}

        {isSell && (
          <label className="fld">
            <span>{t.journal.editGot}</span>
            <MoneyInput
              value={got}
              onChange={(v) => {
                setGot(v);
                setGotTouched(true);
              }}
              min={0}
              integer={false}
            />
          </label>
        )}

        {deal.kind === 'inventory' && (
          <label className="fld">
            <span>{t.journal.editNote}</span>
            <input
              className="in"
              value={note}
              placeholder={t.journal.editNotePh}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        )}

        {isSell && (
          <div className="hint">
            {t.journal.editProfit}: <b className={profit >= 0 ? 'accent' : 'bad'}>{moneyCur(profit, cur)}</b>
            {' · '}
            <span className="muted">{t.journal.editStockInfo}</span>
          </div>
        )}

        <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button className="btn btn-accent" onClick={save}>
            {t.common.save}
          </button>
        </div>
      </div>
    </div>
  );
}
