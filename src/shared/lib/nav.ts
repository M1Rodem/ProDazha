/** Фокус перехода между вкладками: какую запись подсветить на целевой странице */
export interface NavFocus {
  /** предмет на Складе */
  stockItem?: string;
  /** операция в Журнале */
  deal?: string;
  /** позиция на Продаже */
  sellItem?: string;
  /** ряд закупки в Скупке */
  buyItem?: string;
}
