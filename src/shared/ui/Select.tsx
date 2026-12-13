import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Icon } from './Icon';

export interface SelectOption {
  value: string;
  label: string;
}

interface Props {
  value: string;
  options: SelectOption[];
  onChange(value: string): void;
}

/** Кастомный дропдаун с анимацией открытия/закрытия (вместо нативного select) */
export default function Select({ value, options, onChange }: Props): ReactElement {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const current = options.find((o) => o.value === value);

  function close(): void {
    setOpen(false);
    setClosing(true);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setClosing(false), 190);
  }

  function openMenu(): void {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setClosing(false);
    setOpen(true);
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
      <div className="sel-box" onClick={() => (open ? close() : openMenu())}>
        <span className="sel-value">{current?.label ?? ''}</span>
        <Icon name="down" size={14} />
      </div>
      {(open || closing) && (
        <div className={`sel-menu ${closing ? 'closing' : ''}`}>
          {options.map((o) => (
            <button
              key={o.value}
              className={`sel-item ${o.value === value ? 'active' : ''}`}
              onClick={() => {
                onChange(o.value);
                close();
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
