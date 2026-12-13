import { useRef, useState, type ChangeEvent, type ReactElement, type MouseEvent as ReactMouseEvent } from 'react';
import { useApp } from '@/app/providers/StateProvider';
import { useI18n } from '@/shared/i18n';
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
 *  перетаскивание мышкой: предмет следует за курсором (в границах списка),
 *  ряды плавно расступаются, на отпускании — плавная посадка на новое место */
export default function ItemsManagerModal({ open, onClose }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items } = state;

  const listRef = useRef<HTMLDivElement>(null);
  const dragIdxRef = useRef<number | null>(null);
  const hoverIdxRef = useRef<number | null>(null);
  const startYRef = useRef(0);
  const rowTopRef = useRef(0); // отступ строки от верха списка
  const rowHRef = useRef(66); // высота строки
  const shiftHRef = useRef(74); // высота строки + отступ
  const listHRef = useRef(0); // видимая высота списка

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [followY, setFollowY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [settle, setSettle] = useState<Record<string, number>>({});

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

  // клемп: предмет не выходит за границы списка
  function clampFollow(raw: number): number {
    const min = -rowTopRef.current;
    const max = listHRef.current - rowHRef.current - rowTopRef.current;
    return Math.max(min, Math.min(max, raw));
  }

  // сдвиг рядов, плавно расступающихся под перетаскиваемым предметом
  function shiftFor(i: number): number {
    if (dragIdx === null || hoverIdx === null || dragIdx === hoverIdx) return 0;
    const H = shiftHRef.current;
    if (hoverIdx > dragIdx) return i > dragIdx && i <= hoverIdx ? -H : 0;
    return i >= hoverIdx && i < dragIdx ? H : 0;
  }

  function onGripMouseDown(e: ReactMouseEvent, i: number): void {
    e.preventDefault();
    const row = (e.currentTarget as HTMLElement).closest('.modal-row');
    const list = listRef.current;
    if (!row || !list) return;
    const rowRect = row.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    rowTopRef.current = rowRect.top - listRect.top;
    rowHRef.current = rowRect.height;
    shiftHRef.current = rowRect.height + 8;
    listHRef.current = listRect.height;
    startYRef.current = e.clientY;
    dragIdxRef.current = i;
    hoverIdxRef.current = i;
    setDragIdx(i);
    setHoverIdx(i);
    setFollowY(0);
    setDragging(true);
    setSettle({});

    function onMove(ev: MouseEvent): void {
      setFollowY(clampFollow(ev.clientY - startYRef.current));
      // строка под курсором
      const rel = ev.clientY - listRef.current!.getBoundingClientRect().top + listRef.current!.scrollTop;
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
      if (from === null || to === null || from === to) {
        dragIdxRef.current = null;
        hoverIdxRef.current = null;
        setDragIdx(null);
        setHoverIdx(null);
        setDragging(false);
        setFollowY(0);
        return;
      }

      // плавная посадка: каждому ряду — offset от старой позиции к новой (FLIP)
      const H = shiftHRef.current;
      const offs: Record<string, number> = {};
      items.forEach((it, i) => {
        let d = 0;
        if (i === from) d = (to - from) * -H;
        else if (from < to ? i > from && i <= to : i >= to && i < from) d = from < to ? -H : H;
        if (Math.abs(d) > 1) offs[it.id] = d;
      });
      setSettle(offs);
      dispatch({ type: 'moveItem', from, to });
      dragIdxRef.current = null;
      hoverIdxRef.current = null;
      setDragIdx(null);
      setHoverIdx(null);
      setDragging(false);
      setFollowY(0);
      // через два кадра — снимаем offsets: ряды плавно доезжают до своих мест
      requestAnimationFrame(() => {
        requestAnimationFrame(() => setSettle({}));
      });
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  if (!open) return <></>;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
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
          {items.map((it, i) => {
            const isDragging = dragIdx === i && dragging;
            const settleOff = settle[it.id];
            const transform = isDragging
              ? `translateY(${followY}px) scale(0.9)`
              : settleOff !== undefined
                ? `translateY(${settleOff}px)`
                : `translateY(${shiftFor(i)}px)`;
            return (
              <div
                className={[
                  'modal-row',
                  it.active ? '' : 'row-off',
                  isDragging ? 'dragging' : '',
                  dragging && dragIdx !== null && dragIdx !== i ? 'row-dim' : '',
                  dragging && hoverIdx === i && dragIdx !== null && dragIdx !== i ? 'drop-target' : '',
                  removingIds.includes(it.id) ? 'removing' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                key={it.id}
                style={{ transform }}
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
            );
          })}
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
