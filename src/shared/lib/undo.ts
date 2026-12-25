/** Единая точка «отменить последнее действие»: тост-кнопка «Отменить» и Ctrl+Z.
 *  Истории нет — отменяется только самое свежее действие (как в торговых терминалах). */

interface UndoEntry {
  label: string;
  run: () => void;
}

let last: UndoEntry | null = null;
const listeners: Array<() => void> = [];

/** Запомнить действие для отмены (вызывается сразу после изменения данных) */
export function armUndo(label: string, run: () => void): void {
  last = { label, run };
  listeners.forEach((l) => l());
}

/** Выполнить отмену последнего действия. Возвращает label или null. */
export function runUndo(): string | null {
  const entry = last;
  last = null;
  listeners.forEach((l) => l());
  entry?.run();
  return entry?.label ?? null;
}

export function canUndo(): boolean {
  return last !== null;
}

/** Подписка для UI (индикатор в шапке) */
export function subscribeUndo(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}
