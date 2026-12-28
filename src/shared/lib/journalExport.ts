/** Запрос экспорта журнала из другого места (палитра команд).
 *  Журнал может монтироваться позже (ленивая страница), поэтому используем флаг:
 *  он «дозванивается» до страницы даже после события. */
let pending = false;

export function requestJournalExport(): void {
  pending = true;
  window.dispatchEvent(new Event('journal-export'));
}

export function consumeJournalExport(): boolean {
  if (!pending) return false;
  pending = false;
  return true;
}
