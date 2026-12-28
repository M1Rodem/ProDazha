import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useApp } from '@/entities/app-state';
import { useI18n } from '@/shared/i18n';
import { Icon } from '@/shared/ui/Icon';
import type { CatalogEntry } from '@/entities/item/model/types';

interface Props {
  onPick: (entry: CatalogEntry) => void;
  /** ID уже занятые — подсветить как «добавлено» */
  taken?: Set<string>;
}

/** Поиск предмета по названию в каталоге stalzone-database */
export default function ItemPicker({ onPick, taken }: Props): ReactElement {
  const { catalog } = useApp();
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [cursor, setCursor] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // клик вне поля закрывает список подсказок
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent): void => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
        setClosing(true);
        window.setTimeout(() => setClosing(false), 160);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const results = useMemo<CatalogEntry[]>(() => {
    const all = catalog?.items ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return all
      .filter(
        (x) =>
          x.n.toLowerCase().includes(q) ||
          x.e.toLowerCase().includes(q) ||
          x.i.toLowerCase() === q,
      )
      .slice(0, 30);
  }, [catalog, query]);

  function pick(entry: CatalogEntry): void {
    onPick(entry);
    setQuery('');
    setOpen(false);
    setClosing(true);
    window.setTimeout(() => setClosing(false), 160);
    setCursor(0);
  }

  function onKeyDown(e: React.KeyboardEvent): void {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(results[cursor]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    setClosing(true);
    window.setTimeout(() => setClosing(false), 160);
    }
  }

  return (
    <div className="picker" ref={boxRef}>
      <div className="picker-row">
        <div className="picker-field">
          <input
            ref={inputRef}
            className="in picker-input"
            placeholder={t.itemsManager.searchPh}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setCursor(0);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
          />
          {query && (
            <button
              type="button"
              className="picker-clear"
              title={t.common.clear}
              aria-label={t.common.clear}
              onClick={() => {
                setQuery('');
                setOpen(true);
                inputRef.current?.focus();
              }}
            >
              <Icon name="close" size={13} />
            </button>
          )}
        </div>
      </div>
      {(open || closing) && query.trim() && (
        <div className={`picker-list ${closing ? 'closing' : ''}`}>
          {results.length === 0 && <div className="picker-empty">{t.itemsManager.noResults}</div>}
          {results.map((x, i) => (
            <button
              key={x.i}
              className={`picker-item ${i === cursor ? 'hl' : ''} ${taken?.has(x.i) ? 'taken' : ''}`}
              onMouseEnter={() => setCursor(i)}
              onClick={() => pick(x)}
            >
              <span className={`rank-dot k-${(x.k || 'RANK_STALKER').replace('RANK_', '').toLowerCase()}`} />
              <span className="picker-name">{x.n}</span>
              <span className="picker-cat">{x.c}</span>
              <span className="picker-id mono">{x.i}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
