import { useState, type ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import './item-img.css';


/** URL иконки предмета в базе stalzone-database */
export function iconUrlFor(auctionId: string, category: string): string | null {
  if (!auctionId || !category) return null;
  return `https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/ru/icons/${category}/${auctionId}.png`;
}

/** Встроенные иконки для дефолтных предметов (без ID аукциона) */
const DEFAULT_ICONS: Record<string, string> = {
  'Огромный подарок': '/icons/gift-huge.png',
  'Большой подарок': '/icons/gift-big.png',
  'Обычный подарок': '/icons/gift-common.png',
  'Маленький подарок': '/icons/gift-small.png',
  'Скромный подарок': '/icons/gift-modest.png',
};

interface Props {
  auctionId: string;
  category: string;
  name: string;
  size?: number;
  /** своя иконка (data URL) — высший приоритет */
  iconData?: string | null;
}

/** Иконка предмета: своя → база stalzone → встроенная → заглушка (первая буква) */
export default function ItemImg({ auctionId, category, name, size = 22, iconData }: Props): ReactElement {
  const { t } = useI18n();
  const remote = iconUrlFor(auctionId, category);
  const local = DEFAULT_ICONS[name] ?? null;
  const [remoteFailed, setRemoteFailed] = useState(false);

  const url = iconData ?? (remoteFailed ? local : (remote ?? local));

  if (!url) {
    return (
      <span
        className="item-ph"
        style={{ width: size, height: size, fontSize: size * 0.45 }}
        title={t.common.imageUnavailable}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={url}
      width={size}
      height={size}
      className="item-img"
      alt=""
      loading="lazy"
      onError={() => {
        if (remote && !remoteFailed && !iconData) setRemoteFailed(true);
      }}
    />
  );
}
