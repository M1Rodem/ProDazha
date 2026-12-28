import type { ReactElement, CSSProperties, MouseEvent as ReactMouseEvent } from 'react';import type { Item } from '@/entities/item/model/types';
import { money } from '@/shared/lib/format';
import { useI18n } from '@/shared/i18n';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';

interface Props {
  item: Item;
  /** list — рабочий ряд списка; ghost — статичная копия карточки, летящая за курсором */
  variant?: 'list' | 'ghost';
  /** доп. классы list-ряда (row-off / drag-placeholder / row-dim / removing) */
  className?: string;
  style?: CSSProperties;
  onGripDown?(e: ReactMouseEvent): void;
  onToggle?(): void;
  onPickIcon?(): void;
  onRemoveIcon?(): void;
  onRename?(name: string): void;
  onSetId?(id: string): void;
  onSetLot?(lot: number): void;
  onDelete?(): void;
}

/** Ряд «Все предметы»: grip, активность, иконка с кнопками, имя/ID, метаданные, удаление.
 *  Один компонент и для списка, и для карточки-призрака — вид карточки всегда одинаковый. */
export default function ItemRow({
  item,
  variant = 'list',
  className,
  style,
  onGripDown,
  onToggle,
  onPickIcon,
  onRemoveIcon,
  onRename,
  onSetId,
  onSetLot,
  onDelete,
}: Props): ReactElement {
  const { t } = useI18n();
  const ghost = variant === 'ghost';

  return (
    <div
      className={ghost ? 'modal-row drag-ghost' : ['modal-row', className].filter(Boolean).join(' ')}
      style={style}
      data-id={ghost ? undefined : item.id}
    >
      <span
        className="row-grip"
        title={ghost ? undefined : t.itemsManager.dragHint}
        onMouseDown={ghost ? undefined : onGripDown}
      >
        <Icon name="grip" size={14} />
      </span>
      <input
        type="checkbox"
        className="act-check"
        checked={item.active}
        readOnly={ghost}
        aria-label={ghost ? undefined : `${t.itemsManager.activeHint}: ${item.name}`}
        title={ghost ? undefined : t.itemsManager.activeHint}
        onChange={ghost ? undefined : onToggle}
      />
      <div className="modal-icon">
        <ItemImg
          auctionId={item.auctionId}
          category={item.category}
          name={item.name}
          size={44}
          iconData={item.iconData}
        />
        <div className="modal-icon-btns">
          {ghost ? (
            <span className="icon-btn">
              <Icon name="image" size={14} />
            </span>
          ) : (
            <>
              <button className="icon-btn" title={t.itemsManager.uploadIcon} aria-label={t.itemsManager.uploadIcon} onClick={onPickIcon}>
                <Icon name="image" size={14} />
              </button>
              {item.iconData && (
                <button
                  className="icon-btn"
                  title={t.itemsManager.removeIcon}
                  aria-label={t.itemsManager.removeIcon}
                  onClick={onRemoveIcon}
                >
                  <Icon name="imageOff" size={14} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <div className="modal-fields">
        <input
          className="in name-in"
          value={item.name}
          readOnly={ghost}
          onChange={ghost ? undefined : (e) => onRename?.(e.target.value)}
        />
        <input
          className="in mono id-in"
          placeholder={t.itemsManager.idPh}
          value={item.auctionId}
          readOnly={ghost}
          onChange={ghost ? undefined : (e) => onSetId?.(e.target.value.trim())}
        />
      </div>
      <div className="modal-meta mono">
        <div>
          {t.itemsManager.stock} <b>{item.stock}</b> {t.itemsManager.pcs}
        </div>
        <div className="muted">
          {t.itemsManager.buy} {money(item.buy)}
        </div>
        <div className="muted">
          {t.itemsManager.sell} {money(item.sell)}
        </div>
        <label className="lot-row">
          <span className="muted">{t.itemsManager.lot}</span>
          <input
            className="in mono lot-in"
            type="number"
            min={1}
            max={99999}
            value={item.lotSize}
            readOnly={ghost}
            onChange={
              ghost
                ? undefined
                : (e) => onSetLot?.(Math.max(1, Math.floor(Number(e.target.value) || 1)))
            }
          />
        </label>
      </div>
      {ghost ? (
        <span className="icon-btn">
          <Icon name="trash" size={16} />
        </span>
      ) : (
        <button className="icon-btn" title={t.itemsManager.deleteItem} aria-label={t.itemsManager.deleteItem} onClick={onDelete}>
          <Icon name="trash" size={16} />
        </button>
      )}
    </div>
  );
}
