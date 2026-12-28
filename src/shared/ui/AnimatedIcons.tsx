import type { ReactElement, ReactNode } from 'react';
import type { IconName } from './Icon';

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

/* ── Дашборд: столбики-плитки волнуются снизу вверх ── */
function AIDash({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <rect className="ai-d-r1" width="7" height="9" x="3" y="3" rx="1" />
      <rect className="ai-d-r2" width="7" height="5" x="14" y="3" rx="1" />
      <rect className="ai-d-r3" width="7" height="9" x="14" y="12" rx="1" />
      <rect className="ai-d-r4" width="7" height="5" x="3" y="16" rx="1" />
    </Svg>
  );
}

/* ── Скупка: корзина подъезжает слева, колёса крутятся ── */
function AICart({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-c-body"
        d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"
      />
      <circle className="ai-c-w1" cx="8" cy="21" r="1" />
      <circle className="ai-c-w2" cx="19" cy="21" r="1" />
    </Svg>
  );
}

/* ── Склад: здание осаживается, полки прорисовываются ── */
function AIWarehouse({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-w-body"
        d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"
      />
      <path className="ai-w-shelf1" pathLength={1} d="M6 18h12" />
      <path className="ai-w-shelf2" pathLength={1} d="M6 14h12" />
      <rect className="ai-w-door" width="12" height="12" x="6" y="10" />
    </Svg>
  );
}

/* ── Продажа: линия тренда рисуется вверх, наконечник впрыгивает ── */
function AITrend({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <polyline className="ai-tr-line" pathLength={1} points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline className="ai-tr-head" points="16 7 22 7 22 13" />
    </Svg>
  );
}

/* ── Реклама: рупор даёт отдачу, ручка подпрыгивает ── */
function AIAds({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-ads-horn" d="m3 11 18-5v12L3 14v-3z" />
      <path className="ai-ads-hold" d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </Svg>
  );
}

/* ── Сохранить: дискета проседает, шторка задвигается ── */
function AISave({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-sv-frame"
        d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
      />
      <path className="ai-sv-shutter" d="M7 3v4a1 1 0 0 0 1 1h7" />
      <path className="ai-sv-label" d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
    </Svg>
  );
}

/* ── Предупреждение: треугольник мотает головой, восклицание дёргается ── */
function AIWarn({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-warn-tri"
        d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"
      />
      <path className="ai-warn-bang" d="M12 9v4" />
      <path className="ai-warn-dot" d="M12 17h.01" />
    </Svg>
  );
}

/* ── Поиск: линза наезжает, ручка дорисовывается ── */
function AISearch({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <circle className="ai-s-ring" cx="11" cy="11" r="8" />
      <path className="ai-s-handle" pathLength={1} d="m21 21-4.3-4.3" />
    </Svg>
  );
}

/* ── Шеврон Select: рисуется при hover, разворачивается при открытии ── */
function AIDown({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-dn-chev" pathLength={1} d="m6 9 6 6 6-6" />
    </Svg>
  );
}

/* ── Калькулятор: корпус осаживается, кнопки нажимаются каскадом ── */
function AICalc({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <rect className="ai-ca-frame" width="16" height="20" x="4" y="2" rx="2" />
      <line className="ai-ca-screen" x1="8" x2="16" y1="6" y2="6" />
      <line className="ai-ca-line" pathLength={1} x1="16" x2="16" y1="14" y2="18" />
      <path className="ai-ca-d1" d="M16 10h.01" />
      <path className="ai-ca-d2" d="M12 10h.01" />
      <path className="ai-ca-d3" d="M8 10h.01" />
      <path className="ai-ca-d4" d="M12 14h.01" />
      <path className="ai-ca-d5" d="M8 14h.01" />
      <path className="ai-ca-d6" d="M12 18h.01" />
      <path className="ai-ca-d7" d="M8 18h.01" />
    </Svg>
  );
}

/* ── Обмен: штрихи рисуются, стрелки съезжаются навстречу ── */
function AISwap({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-sw-head1" d="M8 3 4 7l4 4" />
      <path className="ai-sw-shaft1" pathLength={1} d="M4 7h16" />
      <path className="ai-sw-head2" d="m16 21 4-4-4-4" />
      <path className="ai-sw-shaft2" pathLength={1} d="M20 17H4" />
    </Svg>
  );
}

/* ── Добавить иконку: рамка рисуется, плюс вспыхивает ── */
function AIImagePlus({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-im-frame"
        pathLength={1}
        d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"
      />
      <path className="ai-im-plus1" pathLength={1} d="M16 5h6" />
      <path className="ai-im-plus2" pathLength={1} d="M19 2v6" />
      <path className="ai-im-mnt" pathLength={1} d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
      <circle className="ai-im-sun" cx="9" cy="9" r="2" />
    </Svg>
  );
}

/* ── Нет иконки: перечёркивание рисуется, картинка мигает ── */
function AIImageOff({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <g className="ai-io-img">
        <path d="M10.41 10.41a2 2 0 1 1-2.83-2.83" />
        <line x1="13.5" x2="6" y1="13.5" y2="21" />
        <line x1="18" x2="21" y1="12" y2="15" />
        <path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59" />
        <path d="M21 15V5a2 2 0 0 0-2-2H9" />
      </g>
      <line className="ai-io-slash" pathLength={1} x1="2" x2="22" y1="2" y2="22" />
    </Svg>
  );
}

/* ── Drag-ручка: точки дышат волной ── */
function AIGrip({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <circle className="ai-gr-d1" cx="9" cy="12" r="1" />
      <circle className="ai-gr-d2" cx="9" cy="5" r="1" />
      <circle className="ai-gr-d3" cx="9" cy="19" r="1" />
      <circle className="ai-gr-d4" cx="15" cy="12" r="1" />
      <circle className="ai-gr-d5" cx="15" cy="5" r="1" />
      <circle className="ai-gr-d6" cx="15" cy="19" r="1" />
    </Svg>
  );
}

/* ── Папка: приоткрывается наклоном ── */
function AIFolder({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-fd-body"
        d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"
      />
    </Svg>
  );
}

/* ── Открытая папка: контур прорисовывается ── */
function AIFolderOpen({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-fo-path"
        pathLength={1}
        d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"
      />
    </Svg>
  );
}

/* ── Карандаш: рисуется с росчерком ── */
function AIEdit({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-ed-body"
        pathLength={1}
        d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
      />
      <path className="ai-ed-tip" pathLength={1} d="m15 5 4 4" />
    </Svg>
  );
}

/* ── Продажа: монеты падают в руку, рука подхватывает ── */
function AISell({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path
        className="ai-sell-palm"
        pathLength={1}
        d="M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17"
      />
      <path
        className="ai-sell-hand"
        d="m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9"
      />
      <path className="ai-sell-wrist" pathLength={1} d="m2 16 6 6" />
      <circle className="ai-sell-coin1" cx="16" cy="9" r="2.9" />
      <circle className="ai-sell-coin2" cx="6" cy="5" r="3" />
    </Svg>
  );
}

/* Части-анимации для имён из IconName; не перечисленные здесь — обычные react-icons */
export const ANIMATED_ICONS: Partial<Record<IconName, (p: { size: number }) => ReactElement>> = {
  refresh: AIRefresh,
  gear: AIGear,
  globe: AIGlobe,
  close: AIClose,
  plus: AIPlus,
  trash: AITrash,
  copy: AICopy,
  tag: AITag,
  book: AIBook,
  dash: AIDash,
  cart: AICart,
  warehouse: AIWarehouse,
  trend: AITrend,
  ads: AIAds,
  save: AISave,
  warn: AIWarn,
  search: AISearch,
  down: AIDown,
  calc: AICalc,
  swap: AISwap,
  image: AIImagePlus,
  imageOff: AIImageOff,
  grip: AIGrip,
  folder: AIFolder,
  open: AIFolderOpen,
  edit: AIEdit,
  sell: AISell,
};

/* ── переиспользуемые из первой партии ── */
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

function AIGlobe({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <circle className="ai-g-ring" pathLength={1} cx="12" cy="12" r="10" />
      <path className="ai-g-mer" pathLength={1} d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path className="ai-g-eq" pathLength={1} d="M2 12h20" />
    </Svg>
  );
}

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

function AIPlus({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-p-h" pathLength={1} d="M5 12h14" />
      <path className="ai-p-v" pathLength={1} d="M12 5v14" />
    </Svg>
  );
}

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

function AICopy({ size }: { size: number }): ReactElement {
  return (
    <Svg size={size}>
      <path className="ai-copy-back" d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
      <rect className="ai-copy-front" width="14" height="14" x="8" y="8" rx="2" ry="2" />
    </Svg>
  );
}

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
