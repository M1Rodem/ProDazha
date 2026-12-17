import type { ReactElement } from 'react';

export type Period = 'all' | 'today' | '7d' | '30d';

const OPTIONS: Array<{ id: Period; label: string }> = [
  { id: 'all', label: 'Всё время' },
  { id: 'today', label: 'Сегодня' },
  { id: '7d', label: '7 дней' },
  { id: '30d', label: '30 дней' },
];

/** ts начала периода; null — без ограничения */
export function periodStart(p: Period): number | null {
  if (p === 'all') return null;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (p === 'today') return d.getTime();
  if (p === '7d') return d.getTime() - 6 * 86400000;
  return d.getTime() - 29 * 86400000;
}

interface Props {
  value: Period;
  onChange(p: Period): void;
}

/** Переключатель периода для графиков: Всё время / Сегодня / 7 дней / 30 дней */
export default function PeriodFilter({ value, onChange }: Props): ReactElement {
  return (
    <div className="period-filter">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          className={`period-chip ${value === o.id ? 'active' : ''}`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
