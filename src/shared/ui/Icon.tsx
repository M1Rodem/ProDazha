import type { ReactElement } from 'react';
import type { IconType } from 'react-icons';
import { ANIMATED_ICONS } from './AnimatedIcons';
import './animated-icons.css';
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
  LuMinus,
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
  LuCheck,
  LuBanknote,
  LuHeart,
  LuExternalLink,
  LuDelete,
  LuHandCoins,
  LuEye,
  LuEyeOff,
  LuSlidersHorizontal,
} from 'react-icons/lu';

const ICONS = {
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
  minus: LuMinus,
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
  check: LuCheck,
  money: LuBanknote,
  heart: LuHeart,
  external: LuExternalLink,
  backspace: LuDelete,
  sell: LuHandCoins,
  eye: LuEye,
  eyeOff: LuEyeOff,
  tune: LuSlidersHorizontal,
} as const satisfies Record<string, IconType>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }): ReactElement {
  const Custom = ANIMATED_ICONS[name as keyof typeof ANIMATED_ICONS];
  const Cmp = ICONS[name];
  return (
    <span className="icon-wrap" data-icon={name} style={{ fontSize: size }} aria-hidden>
      {Custom ? <Custom size={size} /> : <Cmp size={size} strokeWidth={1.8} />}
    </span>
  );
}
