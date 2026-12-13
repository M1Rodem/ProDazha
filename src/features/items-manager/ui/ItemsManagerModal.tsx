import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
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

/** Модалка «Все предметы»: переименование, ID, чекбокс активности, своя иконка */
export default function ItemsManagerModal({ open, onClose }: Props): ReactElement {
  const { state, dispatch } = useApp();
  const { t } = useI18n();
  const { items } = state;
  const dragFrom = useRef<number | null>(null);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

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
        <div className="modal-list">
          {items.map((it, i) => (
            <div
              className={`modal-row ${it.active ? '' : 'row-off'} ${
                dragging ? 'dragging' : ''
              } ${
                dropIdx === i && dragFrom.current !== null && dragFrom.current !== i ? 'drop-target' : ''
              }`}
              key={it.id}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDropIdx(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const from = dragFrom.current;
                if (from !== null && from !== i) dispatch({ type: 'moveItem', from, to: i });
                dragFrom.current = null;
                setDropIdx(null);
              }}
            >
              <span
                className="row-grip"
                draggable
                title={t.itemsManager.dragHint}
                onDragStart={(e) => {
                  dragFrom.current = i;
                  setDragging(true);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  dragFrom.current = null;
                  setDragging(false);
                  setDropIdx(null);
                }}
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
                onClick={() => dispatch({ type: 'removeItem', id: it.id })}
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
