import { useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useApp } from '@/app/providers/StateProvider';
import { fileToIconData } from '../lib/file-to-icon';
import { money } from '@/shared/lib/format';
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
  const { items } = state;
  const [msg, setMsg] = useState('');

  const iconInputRef = useRef<HTMLInputElement>(null);
  const iconTarget = useRef<string | null>(null);

  function flash(text: string): void {
    setMsg(text);
    window.setTimeout(() => setMsg(''), 2000);
  }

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
      flash('✓ Иконка обновлена');
    } catch (err) {
      flash(`Ошибка: ${String(err)}`);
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
            Все предметы{' '}
            <span className="muted">
              · {items.length} · активных {items.filter((i) => i.active).length} · с ID{' '}
              {items.filter((i) => i.auctionId).length}
            </span>
          </div>
          <button className="icon-btn" title="Закрыть" onClick={onClose}>
            ✕
          </button>
        </div>
        {msg && <div className="note ok-note">{msg}</div>}
        <div className="modal-list">
          {items.map((it) => (
            <div className={`modal-row ${it.active ? '' : 'row-off'}`} key={it.id}>
              <input
                type="checkbox"
                className="act-check"
                checked={it.active}
                title="Активен — предмет виден на Складе, Скупке, Продаже, Аукционе и в объявлениях"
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
                    title="Загрузить свою иконку (PNG)"
                    onClick={() => pickIcon(it.id)}
                  >
                    <Icon name="image" size={14} />
                  </button>
                  {it.iconData && (
                    <button
                      className="icon-btn"
                      title="Убрать свою иконку"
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
                  placeholder="ID аукциона — нет, если цены вручную"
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
                  склад <b>{it.stock}</b> шт
                </div>
                <div className="muted">закуп {money(it.buy)}</div>
                <div className="muted">прод {money(it.sell)}</div>
              </div>
              <button
                className="icon-btn"
                title="Удалить предмет"
                onClick={() => dispatch({ type: 'removeItem', id: it.id })}
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
          {items.length === 0 && <div className="empty">Предметов нет.</div>}
        </div>
        <div className="btn-row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
          <button className="btn btn-accent" onClick={onClose}>
            Готово
          </button>
        </div>
      </div>
    </div>
  );
}
