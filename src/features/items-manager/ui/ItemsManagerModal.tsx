import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { useDialog } from '@/shared/lib/useDialog';
import { fileToIconData } from '../lib/file-to-icon';
import { useDragReorder } from '../lib/useDragReorder';
import { toast } from '@/shared/lib/toast';
import { uid } from '@/shared/lib/format';
import type { Deal } from '@/entities/deal/model/types';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import { Icon } from '@/shared/ui/Icon';
import ItemRow from './ItemRow';
import './items-manager.css';

interface Props {
  open: boolean;
  onClose(): void;
  /** «Добавить предмет»: закрыть список и перейти к добавлению в Настройках → Товары */
  onAddItem?(): void;
}

/** Модалка «Все предметы»: переименование, ID, чекбокс активности, своя иконка,
 *  перетаскивание: карточка-призрак летит за курсором, ряды затемняются, живой reorder */
export default function ItemsManagerModal({ open, onClose, onAddItem }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items } = state;
  const { visible, closing } = useModalLifecycle(open);
  const modalRef = useRef<HTMLDivElement>(null);
  useDialog(modalRef, visible, onClose);

  const listRef = useRef<HTMLDivElement>(null);
  const drag = useDragReorder({ listRef, onMove: (from, to) => dispatch({ type: 'moveItem', from, to }) });
  const { dragId, ghost, settling, onGripMouseDown } = drag;

  const [removingIds, setRemovingIds] = useState<string[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  // подтверждение удаления при остатке на складе
  const [delTarget, setDelTarget] = useState<typeof items[number] | null>(null);

  const iconInputRef = useRef<HTMLInputElement>(null);
  const iconTarget = useRef<string | null>(null);

  function pickIcon(id: string): void {
    iconTarget.current = id;
    iconInputRef.current?.click();
  }

  async function onIconFile(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    const id = iconTarget.current;
    e.target.value = '';
    if (!file || !id) return;
    try {
      const data = await fileToIconData(file, {
        notImage: t.itemsManager.iconNotImage,
        readFail: t.itemsManager.iconReadFail,
        openFail: t.itemsManager.iconOpenFail,
        canvasFail: t.itemsManager.iconCanvasFail,
      });
      dispatch({ type: 'updateItem', id, patch: { iconData: data } });
      toast(t.itemsManager.iconUpdatedToast);
    } catch (err) {
      toast(t.itemsManager.iconFail(String(err)));
    }
  }

  // подтверждение нужно только при остатке на складе; пустой предмет удаляется сразу
  function deleteItem(id: string): void {
    const it = items.find((x) => x.id === id);
    if (!it || removingIds.includes(id)) return;
    if (Math.max(0, it.stock) > 0) {
      setDelTarget(it);
      return;
    }
    removeNow(id);
  }

  function removeNow(id: string): void {
    if (removingIds.includes(id)) return;
    // остаток удаляемого предмета списываем корректировкой (капитал не двигается, история в журнале)
    const it = items.find((x) => x.id === id);
    const stock = it ? Math.max(0, it.stock) : 0;
    if (it && stock > 0) {
      const writeOff: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'inventory',
        channel: 'direct',
        itemId: it.id,
        itemName: it.name,
        qty: -stock,
        price: 0,
        paid: 0,
        got: 0,
        profit: 0,
        stockDelta: -stock,
        note: t.itemsManager.deleteWriteOffNote,
      };
      dispatch({ type: 'addDeal', deal: writeOff });
      dispatch({ type: 'updateItem', id: it.id, patch: { stock: 0 } });
    }
    setRemovingIds((s) => [...s, id]);
    window.setTimeout(() => {
      dispatch({ type: 'removeItem', id });
      setRemovingIds((s) => s.filter((x) => x !== id));
    }, 180);
  }

  if (!visible) return <></>;

  const draggedItem = dragId ? items.find((i) => i.id === dragId) : null;

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={onClose}>
      <div
        ref={modalRef}
        className={`modal modal-wide ${closing ? 'closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t.itemsManager.title}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={iconInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => void onIconFile(e)}
        />
        <div className="card-head">
          <div className="card-title">
            {t.itemsManager.title}{' '}
            <span className="muted">
              · {items.length} · {t.itemsManager.active(items.filter((i) => i.active).length)} ·{' '}
              {t.itemsManager.withId(items.filter((i) => i.auctionId).length)}
            </span>
          </div>
          <button className="icon-btn" title={t.itemsManager.close} aria-label={t.itemsManager.close} onClick={onClose}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="modal-list" ref={listRef}>
          {items.length > 0 && (
            <div className="im-head" aria-hidden="true">
              <span />
              <span />
              <span />
              <span>{t.itemsManager.colItem}</span>
              <span>{t.itemsManager.colId}</span>
              <span className="im-head-num">{t.itemsManager.colStock}</span>
              <span className="im-head-num">{t.itemsManager.colBuy}</span>
              <span className="im-head-num">{t.itemsManager.colSell}</span>
              <span />
              <span />
            </div>
          )}
          {items.map((it, i) => (
            <ItemRow
              key={it.id}
              item={it}
              variant="list"
              expanded={expandedId === it.id}
              onToggleDetails={() => setExpandedId((cur) => (cur === it.id ? null : it.id))}
              className={[
                it.active ? '' : 'row-off',
                dragId !== null && !settling
                  ? dragId === it.id
                    ? 'drag-placeholder'
                    : 'row-dim'
                  : '',
                removingIds.includes(it.id) ? 'removing' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onGripDown={(e) => onGripMouseDown(e, it.id, i)}
              onToggle={() =>
                dispatch({ type: 'updateItem', id: it.id, patch: { active: !it.active } })
              }
              onPickIcon={() => pickIcon(it.id)}
              onRemoveIcon={() =>
                dispatch({ type: 'updateItem', id: it.id, patch: { iconData: null } })
              }
              onRename={(name) => dispatch({ type: 'updateItem', id: it.id, patch: { name } })}
              onSetId={(auctionId) =>
                dispatch({ type: 'updateItem', id: it.id, patch: { auctionId } })
              }
              onDelete={() => deleteItem(it.id)}
            />
          ))}
          {items.length === 0 && <div className="empty">{t.itemsManager.none}</div>}
        </div>
        <div className="im-foot">
          <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
            {onAddItem && (
              <button
                className="btn btn-accent"
                onClick={() => {
                  onClose();
                  onAddItem();
                }}
              >
                <Icon name="plus" size={15} /> {t.itemsManager.addItemBtn}
              </button>
            )}
            <button className="btn" onClick={onClose}>
              {t.common.done}
            </button>
          </div>
        </div>
      </div>

      {/* подтверждение удаления предмета */}
      {delTarget && (
        <ConfirmModal
          open
          title={t.itemsManager.deleteConfirmTitle}
          message={t.itemsManager.deleteConfirmText(delTarget.name, Math.max(0, delTarget.stock))}
          confirmLabel={t.common.delete}
          cancelLabel={t.common.cancel}
          onConfirm={() => {
            const id = delTarget.id;
            setDelTarget(null);
            removeNow(id);
          }}
          onCancel={() => setDelTarget(null)}
        />
      )}

      {/* карточка-призрак: полная копия ряда, летит за курсором */}
      {draggedItem && ghost && (
        createPortal(
          <div
            className={`drag-ghost-fly ${settling ? 'settling' : ''}`}
            style={{
              transform: `translate3d(${ghost.x}px, ${ghost.y}px, 0)`,
              width: ghost.w,
            }}
          >
            <ItemRow item={draggedItem} variant="ghost" style={{ minHeight: ghost.h }} />
          </div>,
          document.body,
        )
      )}
    </div>
  );
}
