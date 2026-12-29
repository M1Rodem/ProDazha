import { useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './tooltip.css';

interface Props {
  /** короткий заголовок карточки */
  title?: string;
  /** пояснение: что считается/что вводить */
  text: ReactNode;
  children: ReactElement;
  /** принудительная сторона; по умолчанию выбирается по месту на экране */
  side?: 'top' | 'bottom';
  /** занять всю ширину родителя (для кнопок на всю ширину) */
  block?: boolean;
}

interface Pos {
  x: number;
  y: number;
  place: 'top' | 'bottom';
  /** центр триггера — чтобы стрелка указывала на него после сдвига карточки */
  anchorX: number;
}

/** Всплывающая карточка-подсказка в стиле тултипа точек графика.
 *  Появляется по наведению и по фокусу (клавиатура), не обрезается контейнерами.
 *  После рендера сдвигается, чтобы целиком оставаться в окне. */
export default function Tooltip({ title, text, children, side, block }: Props): ReactElement {
  const ref = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  function clearTimers(): void {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  }
  useEffect(() => clearTimers, []);

  function showNow(): void {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const place = side ?? (r.top >= 110 ? 'top' : 'bottom');
    const anchorX = r.left + r.width / 2;
    setPos({
      x: anchorX,
      y: place === 'top' ? r.top - 8 : r.bottom + 8,
      place,
      anchorX,
    });
  }

  // hover-intent: ждём 130ms перед показом, чтобы тултипы не мигали при проносе курсора
  function show(): void {
    clearTimers();
    openTimer.current = window.setTimeout(() => {
      openTimer.current = null;
      showNow();
    }, 130);
  }

  // короткая задержка закрытия (80ms) — можно перевести курсор на соседний элемент без мигания
  function hide(): void {
    if (openTimer.current) {
      window.clearTimeout(openTimer.current);
      openTimer.current = null;
    }
    if (!pos) return;
    if (closeTimer.current) return;
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setPos(null);
    }, 80);
  }

  function showFocus(): void {
    clearTimers();
    showNow();
  }

  function hideFocus(): void {
    clearTimers();
    setPos(null);
  }

  // карточка могла вылезти за край окна (сайдбар у левого края, узкое окно):
  // измеряем и сдвигаем, стрелку наводим на триггер
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!pos || !tip) return;
    const r = tip.getBoundingClientRect();
    const margin = 8;
    let dx = 0;
    if (r.left < margin) dx = margin - r.left;
    else if (r.right > window.innerWidth - margin) dx = window.innerWidth - margin - r.right;
    let dy = 0;
    if (r.top < margin) dy = margin - r.top;
    else if (r.bottom > window.innerHeight - margin) dy = window.innerHeight - margin - r.bottom;

    if (dx !== 0 || dy !== 0) {
      setPos((p) => (p ? { ...p, x: p.x + dx, y: p.y + dy } : p));
      return;
    }

    // стрелка: позиция триггера относительно карточки, с отступом от краёв
    const left = r.left;
    const width = r.width;
    const arrow = Math.min(Math.max(pos.anchorX - left, 16), Math.max(16, width - 16));
    tip.style.setProperty('--tip-arrow-x', `${arrow}px`);
  }, [pos]);

  return (
    <span
      className={`tip-wrap ${block ? 'tip-block' : ''}`}
      ref={ref}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocusCapture={showFocus}
      onBlurCapture={hideFocus}
    >
      {children}
      {pos &&
        createPortal(
          <span
            ref={tipRef}
            className={`tip ${pos.place}`}
            style={{ left: pos.x, top: pos.y }}
            role="tooltip"
          >
            {title && <b className="tip-title">{title}</b>}
            <span className="tip-text">{text}</span>
          </span>,
          document.body,
        )}
    </span>
  );
}
