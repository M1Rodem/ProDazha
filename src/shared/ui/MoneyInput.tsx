import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { money, moneyDecimal } from '@/shared/lib/format';
import { parseMoneyInput } from '@/shared/lib/money';

export interface MoneyInputProps {
  value: number;
  onChange(n: number): void;
  /** когда применять значение: по потере фокуса/Enter или сразу (live) */
  commitOn?: 'blur' | 'enter' | 'live';
  min?: number;
  max?: number;
  /** целые значения (по умолчанию), false — допускаем дробные (комиссия, %%) */
  integer?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  title?: string;
  ariaLabel?: string;
  /** Enter обработан снаружи (навигация по таблице) — blur не вызывается */
  onEnter?(): void;
  /** Tab обработан снаружи */
  onTab?(shift: boolean): void;
  /** Esc — откат к последнему значению */
  onEscape?(): void;
  inputRef?: (el: HTMLInputElement | null) => void;
  dataCol?: string;
  dataRow?: number;
  disabled?: boolean;
  suffix?: string;
  compact?: boolean;
}

/**
 * Числовое поле «как в игре»: 12к, 1.5кк, 12 500, 12000*3.
 * Пока поле в фокусе — сырой текст; вне фокуса — с разделителями разрядов.
 */
export default function MoneyInput({
  value,
  onChange,
  commitOn = 'live',
  min,
  max,
  integer = true,
  placeholder,
  className,
  autoFocus,
  title,
  ariaLabel,
  onEnter,
  onTab,
  onEscape,
  inputRef,
  dataCol,
  dataRow,
  disabled,
  suffix,
  compact,
}: MoneyInputProps): ReactElement {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const boxRef = useRef<HTMLInputElement | null>(null);

  const shown =
    draft !== null ? draft : value === 0 ? '' : integer ? money(value) : moneyDecimal(value);

  useEffect(() => {
    if (autoFocus) boxRef.current?.focus();
  }, [autoFocus]);

  function clampValue(n: number): number {
    let v = integer ? Math.trunc(n) : n;
    if (min !== undefined) v = Math.max(min, v);
    if (max !== undefined) v = Math.min(max, v);
    return v;
  }

  function commit(): void {
    if (draft === null) return;
    // пустое поле = 0 (стёр число → значение очищается, а не откатывается к старому)
    const parsed = draft.trim() === '' ? 0 : parseMoneyInput(draft);
    setDraft(null);
    setInvalid(false);
    if (parsed === null) return; // откат к прежнему значению
    const next = clampValue(parsed);
    if (next !== value) onChange(next);
  }

  function live(text: string): void {
    if (text.trim() === '') {
      setInvalid(false);
      const next = clampValue(0);
      if (next !== value) onChange(next);
      return;
    }
    const parsed = parseMoneyInput(text);
    if (parsed === null) {
      setInvalid(text.trim().length > 0);
      return;
    }
    setInvalid(false);
    const next = clampValue(parsed);
    if (next !== value) onChange(next);
  }

  function step(dir: number, e: KeyboardEvent<HTMLInputElement>): void {
    e.preventDefault();
    const base = draft !== null ? parseMoneyInput(draft) ?? value : value;
    const stepSize = e.shiftKey ? 100 : e.altKey ? 1000 : 1;
    const next = clampValue(base + dir * stepSize);
    setDraft(null);
    setInvalid(false);
    if (next !== value) onChange(next);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
      if (onEnter) onEnter();
      else boxRef.current?.blur();
      return;
    }
    if (e.key === 'Tab') {
      if (onTab) {
        e.preventDefault();
        commit();
        onTab(e.shiftKey);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(null);
      setInvalid(false);
      onEscape?.();
      boxRef.current?.blur();
      return;
    }
    if (e.key === 'ArrowUp') step(1, e);
    if (e.key === 'ArrowDown') step(-1, e);
  }

  return (
    <span className={`money-in ${suffix ? 'has-suffix' : ''} ${compact ? 'compact' : ''}`}>
      <input
        ref={(el) => {
          boxRef.current = el;
          inputRef?.(el);
        }}
        className={`in mono ${invalid ? 'invalid' : ''} ${className ?? ''}`}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        placeholder={placeholder}
        title={title}
        aria-label={ariaLabel}
        value={shown}
        data-col={dataCol}
        data-row={dataRow}
        onChange={(e) => {
          setDraft(e.target.value);
          if (commitOn === 'live') live(e.target.value);
        }}
        onFocus={() => {
          setDraft(value === 0 ? '' : String(value));
          setInvalid(false);
          // выделяем содержимое: правка начинается с чистого числа
          window.requestAnimationFrame(() => boxRef.current?.select());
        }}
        onBlur={commit}
        onKeyDown={onKeyDown}
      />
      {suffix && <span className="money-suffix">{suffix}</span>}
    </span>
  );
}
