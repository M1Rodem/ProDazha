import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Icon } from './Icon';

export interface SelectOption {
  value: string;
  label: string;
}

interface Props {
  value: string;
  options: SelectOption[];
  onChange(value: string): void;
  /** поле поиска внутри меню (для длинных списков) */
  searchable?: boolean;
  /** подпись поиска */
  searchPlaceholder?: string;
}

/** Кастомный дропдаун с анимацией открытия/закрытия (вместо нативного select).
 *  searchable — фильтруемое меню с поиском и клавиатурой (стрелки + Enter). */
export default function Select({ value, options, onChange, searchable = false, searchPlaceholder }: Props): ReactElement {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const closeTimer = useRef<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const current = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    if (!searchable || search.trim() === '') return options;
    const q = search.trim().toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, search, searchable]);

  function close(): void {
    setOpen(false);
    setClosing(true);
    setSearch('');
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setClosing(false), 190);
  }

  function openMenu(): void {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setClosing(false);
    setSearch('');
    setActiveIdx(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function choose(v: string): void {
    onChange(v);
    close();
  }

  function onBoxKey(e: React.KeyboardEvent): void {
    if (open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        boxRef.current?.querySelector<HTMLElement>('.sel-box')?.focus();
        return;
      }
      // после выбора/закрытия возвращаем фокус на поле селекта
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        choose(filtered[activeIdx]?.value ?? value);
        window.setTimeout(() => boxRef.current?.querySelector<HTMLElement>('.sel-box')?.focus(), 0);
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx((i) => Math.min(filtered.length - 1, i + 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx((i) => Math.max(0, i - 1)); return; }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu();
    }
  }

  function onMenuKey(e: React.KeyboardEvent): void {
    if (filtered.length === 0) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      boxRef.current?.querySelector<HTMLElement>('.sel-box')?.focus();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(filtered[activeIdx]?.value ?? value);
    }
  }

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent): void {
      const el = e.target as HTMLElement;
      if (el.closest('.sel-wrap')) return;
      close();
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className="sel-wrap" ref={boxRef}>
      <div
        className={`sel-box ${open ? 'open' : ''}`}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        tabIndex={0}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onBoxKey}
      >
        <span className="sel-value">{current?.label ?? ''}</span>
        <Icon name="down" size={14} />
      </div>
      {(open || closing) && (
        <div
          className={`sel-menu ${closing ? 'closing' : ''}`}
          role="listbox"
          onKeyDown={searchable ? onMenuKey : undefined}
        >
          {searchable && (
            <input
              className="in sel-search"
              placeholder={searchPlaceholder}
              autoFocus
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setActiveIdx(0);
              }}
            />
          )}
          {filtered.map((o, i) => {
            const isActive = o.value === value;
            return (
              <button
                key={o.value}
                className={`sel-item ${isActive ? 'active' : ''} ${searchable && i === activeIdx ? 'hl' : ''} ${!searchable && i === activeIdx ? 'hl' : ''}`}
                role="option"
                aria-selected={isActive}
                tabIndex={-1}
                onMouseEnter={() => setActiveIdx(i)}
                onClick={() => choose(o.value)}
              >
                {o.label}
              </button>
            );
          })}
          {filtered.length === 0 && <div className="sel-empty">{searchPlaceholder}</div>}
        </div>
      )}
    </div>
  );
}
