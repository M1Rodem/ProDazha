import type { ReactElement } from 'react';
import type { IconType } from 'react-icons';
import {
  LuLayoutDashboard,
  LuShoppingCart,
  LuWarehouse,
  LuTrendingUp,
  LuTag,
  LuGlobe,
  LuMegaphone,
  LuBookOpen,
  LuSettings,
  LuPlus,
  LuTrash2,
  LuCopy,
  LuRefreshCw,
  LuSave,
  LuTriangleAlert,
  LuSearch,
  LuChevronDown,
  LuCalculator,
  LuArrowLeftRight,
  LuImagePlus,
  LuImageOff,
  LuX,
  LuGripVertical,
  LuFolder,
  LuFolderOpen,
  LuPencil,
} from 'react-icons/lu';

const ICONS: Record<string, IconType> = {
  dash: LuLayoutDashboard,
  cart: LuShoppingCart,
  warehouse: LuWarehouse,
  trend: LuTrendingUp,
  tag: LuTag,
  globe: LuGlobe,
  ads: LuMegaphone,
  book: LuBookOpen,
  gear: LuSettings,
  plus: LuPlus,
  trash: LuTrash2,
  copy: LuCopy,
  refresh: LuRefreshCw,
  save: LuSave,
  warn: LuTriangleAlert,
  search: LuSearch,
  down: LuChevronDown,
  calc: LuCalculator,
  swap: LuArrowLeftRight,
  image: LuImagePlus,
  imageOff: LuImageOff,
  close: LuX,
  grip: LuGripVertical,
  folder: LuFolder,
  open: LuFolderOpen,
  edit: LuPencil,
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }): ReactElement {
  const Cmp = ICONS[name];
  if (name === 'dash') {
    // кастомная иконка: 4 отдельных квадрата — каждый анимируется своей траекторией
    return (
      <span className="icon-wrap" data-icon="dash" style={{ fontSize: size }} aria-hidden>
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <rect className="dsq1" width="7" height="9" x="3" y="3" rx="1" />
          <rect className="dsq2" width="7" height="5" x="14" y="3" rx="1" />
          <rect className="dsq3" width="7" height="9" x="14" y="12" rx="1" />
          <rect className="dsq4" width="7" height="5" x="3" y="12" rx="1" />
        </svg>
      </span>
    );
  }
  return (
    <span className="icon-wrap" data-icon={name} style={{ fontSize: size }} aria-hidden>
      <Cmp size={size} strokeWidth={1.8} />
    </span>
  );
}
