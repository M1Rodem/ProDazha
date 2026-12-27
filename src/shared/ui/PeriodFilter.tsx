import type { ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import './PeriodFilter.css';

export type Period = 'all' | 'today' | '7d' | '30d';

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
  const { t } = useI18n();
  const options: Array<{ id: Period; label: string }> = [
    { id: 'all', label: t.period.all },
    { id: 'today', label: t.period.today },
    { id: '7d', label: t.period.d7 },
    { id: '30d', label: t.period.d30 },
  ];
  return (
    <div className="period-filter">
      {options.map((o) => (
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
