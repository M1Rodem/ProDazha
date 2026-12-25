import { useRef, useState, type ReactElement, type ReactNode } from 'react';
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
}

/** Всплывающая карточка-подсказка в стиле тултипа точек графика.
 *  Появляется по наведению и по фокусу (клавиатура), не обрезается контейнерами. */
export default function Tooltip({ title, text, children, side }: Props): ReactElement {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; place: 'top' | 'bottom' } | null>(null);

  function show(): void {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const place = side ?? (r.top >= 110 ? 'top' : 'bottom');
    setPos({
      x: Math.min(window.innerWidth - 16, Math.max(16, r.left + r.width / 2)),
      y: place === 'top' ? r.top - 8 : r.bottom + 8,
      place,
    });
  }

  function hide(): void {
    setPos(null);
  }

  return (
    <span
      className="tip-wrap"
      ref={ref}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocusCapture={show}
      onBlurCapture={hide}
    >
      {children}
      {pos &&
        createPortal(
          <span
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
