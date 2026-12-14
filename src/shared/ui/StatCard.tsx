import type { ReactElement, ReactNode } from 'react';

interface Props {
  /** содержимое stat-label (иконка, текст, кнопки) */
  label: ReactNode;
  /** доп. класс на stat-label (например with-icon) */
  labelClass?: string;
  /** содержимое stat-value; null — строка значения не рендерится */
  value?: ReactNode;
  /** доп. класс на stat-value (small accent / small bad / ...) */
  valueClass?: string;
  /** строка stat-sub */
  sub?: ReactNode;
  /** кликабельная карточка: переход на другую вкладку */
  clickable?: { title: string; onOpen(): void };
}

/** Переиспользуемая карточка-статистика: label / value / sub */
export default function StatCard({ label, labelClass, value, valueClass, sub, clickable }: Props): ReactElement {
  return (
    <div
      className={`card stat ${clickable ? 'clickable' : ''}`}
      title={clickable?.title}
      onClick={clickable?.onOpen}
    >
      <div className={`stat-label ${labelClass ?? ''}`}>{label}</div>
      {value != null && <div className={`stat-value ${valueClass ?? ''}`}>{value}</div>}
      {sub != null && <div className="stat-sub">{sub}</div>}
    </div>
  );
}
