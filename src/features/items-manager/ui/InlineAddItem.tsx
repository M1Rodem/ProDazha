import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { loadItemsIndex } from '@/entities/item/api/itemsIndex';
import { makeItem } from '@/entities/item/model/makeItem';
import { toast } from '@/shared/lib/toast';
import { Icon } from '@/shared/ui/Icon';
import type { CatalogEntry } from '@/entities/item/model/types';
import './items-manager.css';

type Suggestion =
  | { kind: 'item'; name: string; id: string }
  | { kind: 'catalog'; name: string; entry: CatalogEntry };

/** Быстрое добавление позиции прямо на рабочем экране: из прайса, каталога или вручную */
export default function InlineAddItem({
  onAdded,
  placeholder,
}: {
  onAdded?(name: string): void;
  placeholder?: string;
}): ReactElement {
  const { state, dispatch, catalog, setCatalog } = useApp();
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);

  // каталог грузим лениво — он нужен только для подсказок
  useEffect(() => {
    if (!catalog) {
      loadItemsIndex()
        .then(setCatalog)
        .catch(() => {
          /* каталог недоступен — работаем без подсказок */
        });
    }
  }, [catalog, setCatalog]);

  const needle = value.trim().toLowerCase();

  const suggestions = useMemo<Suggestion[]>(() => {
    if (!needle) return [];
    const fromItems: Suggestion[] = state.items
      .filter((i) => i.name.toLowerCase().includes(needle))
      .slice(0, 4)
      .map((i) => ({ kind: 'item', name: i.name, id: i.id }));
    const fromCatalog: Suggestion[] = (catalog?.items ?? [])
      .filter(
        (c) =>
          (c.n.toLowerCase().includes(needle) || c.e.toLowerCase().includes(needle)) &&
          !state.items.some((i) => i.auctionId === c.i),
      )
      .slice(0, 6)
      .map((c) => ({ kind: 'catalog', name: c.n, entry: c }));
    return [...fromItems, ...fromCatalog].slice(0, 8);
  }, [needle, state.items, catalog]);

  function close(): void {
    setOpen(false);
    setCursor(0);
  }

  function addCustom(raw: string): void {
    const name = raw.trim();
    if (!name) return;
    const dup = state.items.find((i) => i.name.toLowerCase() === name.toLowerCase());
    if (dup) {
      toast(t.buy.alreadyExists(dup.name));
      close();
      return;
    }
    dispatch({ type: 'addItemWith', item: makeItem({ name }, 1) });
    toast(t.buy.addedToast(name));
    setValue('');
    close();
    onAdded?.(name);
  }

  function pick(s: Suggestion): void {
    if (s.kind === 'item') {
      toast(t.buy.alreadyExists(s.name));
      setValue('');
      close();
      return;
    }
    const entry = s.entry;
    if (state.items.some((i) => i.auctionId === entry.i)) {
      toast(t.buy.alreadyExists(entry.n));
      setValue('');
      close();
      return;
    }
    dispatch({
      type: 'addItemWith',
      item: makeItem({ name: entry.n, category: entry.c, auctionId: entry.i }, 1),
    });
    toast(t.buy.addedToast(entry.n));
    setValue('');
    close();
    onAdded?.(entry.n);
  }

  return (
    <div className="inline-add">
      <div className="inline-add-row">
        <Icon name="plus" size={14} />
        <input
          className="in inline-add-input"
          placeholder={placeholder ?? t.buy.addPlaceholder}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setCursor(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(close, 140)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setCursor((c) => Math.min(c + 1, Math.max(0, suggestions.length - 1)));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (suggestions[cursor]) pick(suggestions[cursor]);
              else addCustom(value);
            } else if (e.key === 'Escape') {
              close();
            }
          }}
        />
      </div>
      {open && needle.length > 0 && (
        <div className="inline-add-list">
          {suggestions.length === 0 && (
            <div className="inline-add-empty">{t.buy.addCustomHint(value.trim())}</div>
          )}
          {suggestions.map((s, i) => (
            <button
              key={s.kind === 'item' ? `i-${s.id}` : `c-${s.entry.i}`}
              className={`inline-add-item ${i === cursor ? 'hl' : ''}`}
              onMouseEnter={() => setCursor(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s);
              }}
            >
              <span className="picker-name">{s.name}</span>
              <span className="muted">
                {s.kind === 'item' ? t.buy.addExisting : t.buy.addFromCatalog}
              </span>
            </button>
          ))}
          {suggestions.length > 0 && (
            <button
              className="inline-add-item create"
              onMouseDown={(e) => {
                e.preventDefault();
                addCustom(value);
              }}
            >
              <Icon name="plus" size={13} />
              <span>{t.buy.addCustom(value.trim())}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
