import { useRef, useState, type ChangeEvent, type DragEvent, type ReactElement } from 'react';
import { useApp } from '@/app/providers/StateProvider';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { fileToIconData } from '../lib/file-to-icon';
import { money } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { Icon } from '@/shared/ui/Icon';
import ItemImg from '@/entities/item/ui/ItemImg';
import './items-manager.css';

interface Props {
  open: boolean;
  onClose(): void;
}

/** Модалка «Все предметы»: переименование, ID, чекбокс активности, своя иконка,
 *  перетаскивание мышкой (за рукоятку, плавная расстановка) */
export default function ItemsManagerModal({ open, onClose }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items } = state;
  const { visible, closing } = useModalLifecycle(open);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [followY, setFollowY] = useState(0);
  const startCursorY = useRef(0);
  const shiftH = useRef(76); // высота строки + отступ, измеряется при старте перетаскивания

  const [removingIds, setRemovingIds] = useState<string[]>([]);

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
      const data = await fileToIconData(file);
      dispatch({ type: 'updateItem', id, patch: { iconData: data } });
      toast(t.itemsManager.iconUpdatedToast);
    } catch (err) {
      toast(t.itemsManager.iconFail(String(err)));
    }
  }

  function deleteItem(id: string): void {
    if (removingIds.includes(id)) return;
    setRemovingIds((s) => [...s, id]);
    window.setTimeout(() => {
      dispatch({ type: 'removeItem', id });
      setRemovingIds((s) => s.filter((x) => x !== id));
    }, 180);
  }

  // сдвиг строк, «расступающихся» под перетаскиваемым предметом
  function shiftFor(i: number): number {
    if (dragIdx === null || hoverIdx === null || dragIdx === hoverIdx) return 0;
    const H = shiftH.current;
    if (hoverIdx > dragIdx) return i > dragIdx && i <= hoverIdx ? -H : 0;
    return i >= hoverIdx && i < dragIdx ? H : 0;
  }

  function onRowDragOver(e: DragEvent, i: number): void {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragIdx !== null) setHoverIdx(i);
  }

  function onListDragOver(e: DragEvent): void {
    if (dragIdx === null) return;
    e.preventDefault();
    // перетаскиваемый предмет следует за курсором
    setFollowY(e.clientY - startCursorY.current);
  }

  function onRowDrop(e: DragEvent): void {
    e.preventDefault();
    const from = dragIdx;
    if (from !== null && hoverIdx !== null && from !== hoverIdx) {
      dispatch({ type: 'moveItem', from, to: hoverIdx });
    }
    setDragIdx(null);
    setHoverIdx(null);
    setDragging(false);
    setFollowY(0);
  }

  function onGripDragStart(e: DragEvent, i: number): void {
    setDragIdx(i);
    setDragging(true);
    startCursorY.current = e.clientY;
    const row = (e.currentTarget as HTMLElement).closest('.modal-row');
    shiftH.current = (row?.getBoundingClientRect().height ?? 66) + 8;
    e.dataTransfer.effectAllowed = 'move';
  }

  function onGripDragEnd(): void {
    setDragIdx(null);
    setHoverIdx(null);
    setDragging(false);
    setFollowY(0);
  }

  if (!visible) return <></>;

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={onClose}>
      <div
        className={`modal modal-wide ${closing ? 'closing' : ''}`}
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
          <button className="icon-btn" title={t.itemsManager.close} onClick={onClose}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="modal-list" onDragOver={onListDragOver}>
          {items.map((it, i) => (
            <div
              className={[
                'modal-row',
                it.active ? '' : 'row-off',
                dragIdx === i && dragging ? 'dragging' : '',
                dragging && dragIdx !== i ? 'row-dim' : '',
                hoverIdx === i && dragIdx !== null && dragIdx !== i ? 'drop-target' : '',
                removingIds.includes(it.id) ? 'removing' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              key={it.id}
              style={{
                transform:
                  dragIdx === i && dragging
                    ? `translateY(${followY}px) scale(1.02)`
                    : `translateY(${shiftFor(i)}px)`,
              }}
              onDragOver={(e) => onRowDragOver(e, i)}
              onDrop={onRowDrop}
            >
              <span
                className="row-grip"
                draggable
                title={t.itemsManager.dragHint}
                onDragStart={(e) => onGripDragStart(e, i)}
                onDragEnd={onGripDragEnd}
              >
                <Icon name="grip" size={14} />
              </span>
              <input
                type="checkbox"
                className="act-check"
                checked={it.active}
                title={t.itemsManager.activeHint}
                onChange={() =>
                  dispatch({ type: 'updateItem', id: it.id, patch: { active: !it.active } })
                }
              />
              <div className="modal-icon">
                <ItemImg
                  auctionId={it.auctionId}
                  category={it.category}
                  name={it.name}
                  size={44}
                  iconData={it.iconData}
                />
                <div className="modal-icon-btns">
                  <button
                    className="icon-btn"
                    title={t.itemsManager.uploadIcon}
                    onClick={() => pickIcon(it.id)}
                  >
                    <Icon name="image" size={14} />
                  </button>
                  {it.iconData && (
                    <button
                      className="icon-btn"
                      title={t.itemsManager.removeIcon}
                      onClick={() =>
                        dispatch({ type: 'updateItem', id: it.id, patch: { iconData: null } })
                      }
                    >
                      <Icon name="imageOff" size={14} />
                    </button>
                  )}
                </div>
              </div>
              <div className="modal-fields">
                <input
                  className="in name-in"
                  value={it.name}
                  onChange={(e) =>
                    dispatch({ type: 'updateItem', id: it.id, patch: { name: e.target.value } })
                  }
                />
                <input
                  className="in mono id-in"
                  placeholder={t.itemsManager.idPh}
                  value={it.auctionId}
                  onChange={(e) =>
                    dispatch({
                      type: 'updateItem',
                      id: it.id,
                      patch: { auctionId: e.target.value.trim() },
                    })
                  }
                />
              </div>
              <div className="modal-meta mono">
                <div>
                  {t.itemsManager.stock} <b>{it.stock}</b> {t.itemsManager.pcs}
                </div>
                <div className="muted">
                  {t.itemsManager.buy} {money(it.buy)}
                </div>
                <div className="muted">
                  {t.itemsManager.sell} {money(it.sell)}
                </div>
              </div>
              <button
                className="icon-btn"
                title={t.itemsManager.deleteItem}
                onClick={() => deleteItem(it.id)}
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
          {items.length === 0 && <div className="empty">{t.itemsManager.none}</div>}
        </div>
        <div className="btn-row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
          <button className="btn btn-accent" onClick={onClose}>
            {t.common.done}
          </button>
        </div>
      </div>
    </div>
  );
}
