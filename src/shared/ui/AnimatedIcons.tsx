import type { ReactElement, ReactNode } from 'react';

/* Part-level анимированные иконки (техника «как трубка в Telegram»):
   иконка = несколько SVG-элементов, каждый анимируется своей CSS-анимацией
   при hover контейнера (кнопки/навигации), затем возвращается в статику.
   Геометрия — точные пути lucide из react-icons/lu. */

function Svg({ size, children }: { size: number; children: ReactNode }): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/* Обновить: дуги прорисовываются по кругу, стрелки-наконечники впрыгивают */
function AIRefresh({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-r-arc" pathLength={1} d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path className="ai-r-arc" pathLength={1} d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path className="ai-r-head" d="M21 3v5h-5" />
      <path className="ai-r-head" d="M8 16H3v5" />
    </Svg>
  );
}

/* Шестерёнка: полный оборот с разгоном-торможением, втулка пульсирует */
function AIGear({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-gear-ring"
        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
      />
      <circle className="ai-gear-hub" cx="12" cy="12" r="3" />
    </Svg>
  );
}

/* Глобус: окружность, меридиан и экватор прорисовываются по очереди */
function AIGlobe({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <circle className="ai-g-ring" pathLength={1} cx="12" cy="12" r="10" />
      <path className="ai-g-mer" pathLength={1} d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path className="ai-g-eq" pathLength={1} d="M2 12h20" />
    </Svg>
  );
}

/* Крестик: четыре луча «выстреливают» из центра */
function AIClose({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-x-seg" pathLength={1} d="M12 12 18 6" />
      <path className="ai-x-seg" pathLength={1} d="M12 12 6 18" />
      <path className="ai-x-seg" pathLength={1} d="M12 12 6 6" />
      <path className="ai-x-seg" pathLength={1} d="M12 12 18 18" />
    </Svg>
  );
}

/* Плюс: горизонталь рисуется, затем вертикаль */
function AIPlus({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-p-h" pathLength={1} d="M5 12h14" />
      <path className="ai-p-v" pathLength={1} d="M12 5v14" />
    </Svg>
  );
}

/* Корзина: крышка приподнимается и падает обратно, прутья волнуются */
function AITrash({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <g className="ai-t-lid">
        <path d="M3 6h18" />
        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      </g>
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <line className="ai-t-l1" x1="10" x2="10" y1="11" y2="17" />
      <line className="ai-t-l2" x1="14" x2="14" y1="11" y2="17" />
    </Svg>
  );
}

/* Копирование: задний лист отлипает от переднего и встаёт на место */
function AICopy({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-copy-back" d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
      <rect className="ai-copy-front" width="14" height="14" x="8" y="8" rx="2" ry="2" />
    </Svg>
  );
}

/* Бирка: качается на отверстии-точке, точка пульсирует */
function AITag({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-tag-body"
        d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"
      />
      <circle className="ai-tag-dot" cx="7.5" cy="7.5" r=".5" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/* Книга: страницы прорисовываются по очереди от корешка */
function AIBook({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-book-l"
        pathLength={1}
        d="M12 21v-14a4 4 0 0 0-4-4H3a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h6a3 3 0 0 1 3 3z"
      />
      <path
        className="ai-book-r"
        pathLength={1}
        d="M12 21v-14a4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3z"
      />
    </Svg>
  );
}

/** Части-анимации для имён из IconName; остальные иконки остаются react-icons */
export const ANIMATED_ICONS: Partial<
  Record<'refresh' | 'gear' | 'globe' | 'close' | 'plus' | 'trash' | 'copy' | 'tag' | 'book', (p: { size: number }) => ReactElement>
> = {
  refresh: AIRefresh,
  gear: AIGear,
  globe: AIGlobe,
  close: AIClose,
  plus: AIPlus,
  trash: AITrash,
  copy: AICopy,
  tag: AITag,
  book: AIBook,
};
