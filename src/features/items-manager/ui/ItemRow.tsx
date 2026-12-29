import type { ReactElement, CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import type { Item } from '@/entities/item/model/types';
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
  /** раскрыта ли панель подробностей (иконка, удаление) */
  expanded?: boolean;
  onToggleDetails?(): void;
  onGripDown?(e: ReactMouseEvent): void;
  onToggle?(): void;
  onPickIcon?(): void;
  onRemoveIcon?(): void;
  onRename?(name: string): void;
  onSetId?(id: string): void;
  onDelete?(): void;
}

/** Ряд «Все предметы»: компактная строка-таблица (перетаскивание, активность, иконка, имя, ID, сводка)
 *  + раскрывающаяся панель подробностей (своя иконка и удаление).
 *  Один компонент и для списка, и для карточки-призрака. */
export default function ItemRow({
  item,
  variant = 'list',
  className,
  style,
  expanded = false,
  onToggleDetails,
  onGripDown,
  onToggle,
  onPickIcon,
  onRemoveIcon,
  onRename,
  onSetId,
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
      <div className="modal-row-main">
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
        <span className="modal-icon">
          <ItemImg
            auctionId={item.auctionId}
            category={item.category}
            name={item.name}
            size={40}
            iconData={item.iconData}
          />
        </span>
        <div className="modal-fields">
          <input
            className="in name-in"
            value={item.name}
            readOnly={ghost}
            aria-label={t.itemsManager.colItem}
            onChange={ghost ? undefined : (e) => onRename?.(e.target.value)}
          />
          <input
            className="in mono id-in"
            placeholder={t.itemsManager.idPh}
            value={item.auctionId}
            readOnly={ghost}
            aria-label={t.itemsManager.colId}
            onChange={ghost ? undefined : (e) => onSetId?.(e.target.value.trim())}
          />
        </div>
        <div className="modal-meta mono">
          <span className="m-stock">
            {item.stock} {t.itemsManager.pcs}
          </span>
          <span className="muted">{money(item.buy)}</span>
          <span className="muted">{money(item.sell)}</span>
        </div>
        {ghost ? (
          <>
            <span className="icon-btn" />
            <span className="icon-btn">
              <Icon name="trash" size={16} />
            </span>
          </>
        ) : (
          <>
            <button
              type="button"
              className={`icon-btn modal-expand ${expanded ? 'open' : ''}`}
              title={expanded ? t.itemsManager.detailsHide : t.itemsManager.detailsShow}
              aria-label={expanded ? t.itemsManager.detailsHide : t.itemsManager.detailsShow}
              aria-expanded={expanded}
              onClick={onToggleDetails}
            >
              <Icon name="down" size={14} />
            </button>
            <button
              type="button"
              className="icon-btn danger"
              title={t.itemsManager.deleteItem}
              aria-label={t.itemsManager.deleteItem}
              onClick={onDelete}
            >
              <Icon name="trash" size={16} />
            </button>
          </>
        )}
      </div>

      {!ghost && expanded && (
        <div className="modal-row-details">
          <button type="button" className="btn modal-detail-btn" onClick={onPickIcon}>
            <Icon name="image" size={14} /> {t.itemsManager.uploadIcon}
          </button>
          {item.iconData && (
            <button type="button" className="btn modal-detail-btn" onClick={onRemoveIcon}>
              <Icon name="imageOff" size={14} /> {t.itemsManager.removeIcon}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
