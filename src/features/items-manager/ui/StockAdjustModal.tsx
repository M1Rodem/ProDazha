import { useState, type ReactElement } from 'react';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { toast } from '@/shared/lib/toast';
import MoneyInput from '@/shared/ui/MoneyInput';
import { Icon } from '@/shared/ui/Icon';
import './items-manager.css';

interface Props {
  itemId: string;
  itemName: string;
  current: number;
  mode: 'in' | 'out';
  onClose(): void;
}

/** Корректировка остатка операцией: приход или списание с причиной.
 *  В отличие от ручной правки числа, оставляет след в журнале и истории предмета. */
export default function StockAdjustModal({
  itemId,
  itemName,
  current,
  mode,
  onClose,
}: Props): ReactElement {
  const { dispatch } = useApp();
  const { t } = useI18n();
  const [qty, setQty] = useState(0);
  const [note, setNote] = useState('');

  function apply(): void {
    if (qty <= 0) return;
    const delta = mode === 'in' ? qty : -qty;
    dispatch({ type: 'stockAdjust', itemId, delta, note });
    toast(t.stock.adjustDone(itemName, delta));
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ width: 'min(460px, calc(100vw - 48px))' }} onClick={(e) => e.stopPropagation()}>
        <div className="card-title">
          {mode === 'in' ? t.stock.adjustIn : t.stock.adjustOut} · {itemName}
        </div>
        <div className="hint muted" style={{ marginBottom: 12 }}>
          {t.stock.adjustNow} <b className="mono">{current}</b> {t.stock.pcs}
        </div>
        <label className="fld">
          <span>{t.stock.adjustQty}</span>
          <MoneyInput value={qty} onChange={setQty} min={1} max={999999} autoFocus placeholder="0" />
        </label>
        <label className="fld">
          <span>{t.stock.adjustNote}</span>
          <input
            className="in"
            value={note}
            placeholder={t.stock.adjustNotePh}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {mode === 'in' ? (
          <div className="hint">{t.stock.adjustInHint}</div>
        ) : (
          <div className="hint">{t.stock.adjustOutHint}</div>
        )}
        <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button className="btn btn-accent" disabled={qty <= 0} onClick={apply}>
            <Icon name={mode === 'in' ? 'plus' : 'trash'} size={14} />
            {t.stock.adjustApply}
          </button>
        </div>
      </div>
    </div>
  );
}
