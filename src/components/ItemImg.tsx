import { useState, type ReactElement } from 'react';

/** URL иконки предмета в базе stalzone-database */
export function iconUrlFor(auctionId: string, category: string): string | null {
  if (!auctionId || !category) return null;
  return `https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/ru/icons/${category}/${auctionId}.png`;
}

interface Props {
  auctionId: string;
  category: string;
  name: string;
  size?: number;
}

/** Иконка предмета с фолбэком-заглушкой (первая буква названия) */
export default function ItemImg({ auctionId, category, name, size = 22 }: Props): ReactElement {
  const url = iconUrlFor(auctionId, category);
  const [err, setErr] = useState(false);

  if (!url || err) {
    return (
      <span
        className="item-ph"
        style={{ width: size, height: size, fontSize: size * 0.45 }}
        title="Иконка недоступна"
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
      onError={() => setErr(true)}
    />
  );
}
