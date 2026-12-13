import { useRef, useState, type ChangeEvent, type ReactElement, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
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
 *  перетаскивание: предмет следует за курсором (ghost в портале), ряды расступаются живым reorder'ом */
export default function ItemsManagerModal({ open, onClose }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items } = state;
  const { visible, closing } = useModalLifecycle(open);

  const listRef = useRef<HTMLDivElement>(null);
  // перетаскивание
  const dragRef = useRef<{ id: string; index: number; grabY: number } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [settling, setSettling] = useState(false);
  const [dragging, setDragging] = useState(false);
  const scrollRaf = useRef(0);
  const lastY = useRef(0);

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

  // строка под курсором → живой reorder
  function hoverAt(clientY: number): void {
    const drag = dragRef.current;
    const list = listRef.current;
    if (!drag || !list) return;
    const rows = Array.from(list.querySelectorAll('.modal-row'));
    let target = rows.length - 1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        target = i;
        break;
      }
    }
    if (target !== drag.index) {
      dispatch({ type: 'moveItem', from: drag.index, to: target });
      drag.index = target;
    }
  }

  function ensureScrollLoop(): void {
    if (scrollRaf.current === 0) scrollRaf.current = requestAnimationFrame(scrollTick);
  }

  // автоскролл списка у краёв
  function scrollTick(): void {
    const list = listRef.current;
    const drag = dragRef.current;
    if (!list || !drag) {
      scrollRaf.current = 0;
      return;
    }
    const rect = list.getBoundingClientRect();
    let s = 0;
    if (lastY.current < rect.top + 34) s = -8;
    else if (lastY.current > rect.bottom - 34) s = 8;
    if (s !== 0) {
      list.scrollTop += s;
      hoverAt(lastY.current);
    }
    scrollRaf.current = requestAnimationFrame(scrollTick);
  }

  function onGripMouseDown(e: ReactMouseEvent, item: typeof items[number], index: number): void {
    e.preventDefault();
    const row = (e.currentTarget as HTMLElement).closest('.modal-row');
    if (!row) return;
    const rect = row.getBoundingClientRect();
    dragRef.current = { id: item.id, index, grabY: e.clientY - rect.top };
    setDragId(item.id);
    setGhost({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
    setDragging(true);
    ensureScrollLoop();

    function onMove(ev: MouseEvent): void {
      lastY.current = ev.clientY;
      if (!dragRef.current) return;
      setGhost((g) => (g ? { ...g, y: ev.clientY - dragRef.current!.grabY } : g));
      hoverAt(ev.clientY);
    }

    function onUp(): void {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (scrollRaf.current) {
        cancelAnimationFrame(scrollRaf.current);
        scrollRaf.current = 0;
      }
      const drag = dragRef.current;
      if (!drag) return;
      // ghost плавно доезжает до своего места в списке
      const rows = Array.from(listRef.current?.querySelectorAll('.modal-row') ?? []);
      const row = rows[drag.index];
      if (row) {
        const r = row.getBoundingClientRect();
        setGhost((g) => (g ? { ...g, x: r.left, y: r.top } : g));
      }
      setSettling(true);
      window.setTimeout(() => {
        setDragId(null);
        setGhost(null);
        setSettling(false);
        dragRef.current = null;
        setDragging(false);
      }, 170);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  if (!visible) return <></>;

  const draggedItem = dragId ? items.find((i) => i.id === dragId) : null;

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
                dragId === it.id ? 'drag-placeholder' : '',
                removingIds.includes(it.id) ? 'removing' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              key={it.id}
            >
              <span
                className="row-grip"
                title={t.itemsManager.dragHint}
                onMouseDown={(e) => onGripMouseDown(e, it, i)}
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

      {/* призматический предмет, летящий за курсором */}
      {draggedItem && ghost && (
        createPortal(
          <div
            className={`drag-ghost ${settling ? 'settling' : ''}`}
            style={{
              left: ghost.x,
              top: ghost.y,
              width: ghost.w,
              minHeight: ghost.h,
            }}
          >
            <span className="row-grip">
              <Icon name="grip" size={14} />
            </span>
            <ItemImg
              auctionId={draggedItem.auctionId}
              category={draggedItem.category}
              name={draggedItem.name}
              size={44}
              iconData={draggedItem.iconData}
            />
            <div className="ghost-body">
              <div className="ghost-name">{draggedItem.name}</div>
              <div className="ghost-sub muted">
                {t.itemsManager.stock} {draggedItem.stock} · {t.itemsManager.buy} {money(draggedItem.buy)}
              </div>
            </div>
          </div>,
          document.body,
        )
      )}
    </div>
  );
}
