import { useRef, useState, type ChangeEvent, type ReactElement, type MouseEvent as ReactMouseEvent } from 'react';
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
 *  перетаскивание мышкой (mouse-события — надёжнее HTML5 DnD) */
export default function ItemsManagerModal({ open, onClose }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items } = state;
  const { visible, closing } = useModalLifecycle(open);

  const listRef = useRef<HTMLDivElement>(null);
  const dragIdxRef = useRef<number | null>(null);
  const hoverIdxRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const shiftHRef = useRef(78);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [followY, setFollowY] = useState(0);
  const [dragging, setDragging] = useState(false);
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

  function onGripMouseDown(e: ReactMouseEvent, i: number): void {
    e.preventDefault();
    dragIdxRef.current = i;
    setDragIdx(i);
    setDragging(true);
    startYRef.current = e.clientY;
    const row = (e.currentTarget as HTMLElement).closest('.modal-row');
    shiftHRef.current = (row?.getBoundingClientRect().height ?? 66) + 8;

    function onMove(ev: MouseEvent): void {
      setFollowY(ev.clientY - startYRef.current);
      // подсвечиваем строку под курсором
      const list = listRef.current;
      if (!list) return;
      const rel = ev.clientY - list.getBoundingClientRect().top + list.scrollTop;
      const idx = Math.max(0, Math.min(items.length - 1, Math.floor(rel / shiftHRef.current)));
      if (hoverIdxRef.current !== idx) {
        hoverIdxRef.current = idx;
        setHoverIdx(idx);
      }
    }

    function onUp(): void {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const from = dragIdxRef.current;
      const to = hoverIdxRef.current;
      if (from !== null && to !== null && from !== to) {
        dispatch({ type: 'moveItem', from, to });
      }
      dragIdxRef.current = null;
      hoverIdxRef.current = null;
      setDragIdx(null);
      setHoverIdx(null);
      setDragging(false);
      setFollowY(0);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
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
        <div className="modal-list" ref={listRef}>
          {items.map((it, i) => (
            <div
              className={[
                'modal-row',
                it.active ? '' : 'row-off',
                dragIdx === i && dragging ? 'dragging' : '',
                dragging && dragIdx !== i ? 'row-dim' : '',
                hoverIdx === i && dragging && dragIdx !== i ? 'drop-target' : '',
                removingIds.includes(it.id) ? 'removing' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              key={it.id}
              style={
                dragIdx === i && dragging
                  ? { transform: `translateY(${followY}px) scale(0.67)` }
                  : undefined
              }
            >
              <span
                className="row-grip"
                title={t.itemsManager.dragHint}
                onMouseDown={(e) => onGripMouseDown(e, i)}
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
