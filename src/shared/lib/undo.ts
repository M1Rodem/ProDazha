/** Единая точка «отменить / повторить действие»: тост-кнопки и Ctrl+Z / Ctrl+Shift+Z.
 *  Хранит стек отмен и стек повторов; у каждого действия есть undo- и redo-замыкание. */

interface UndoEntry {
  label: string;
  run: () => void;
  redo?: () => void;
}

export type UndoKind = 'undo' | 'redo';
type Notifier = (kind: UndoKind, label: string) => void;

const undoStack: UndoEntry[] = [];
const redoStack: UndoEntry[] = [];
const listeners: Array<() => void> = [];
let notifier: Notifier | null = null;
const LIMIT = 50;

function emit(): void {
  listeners.forEach((l) => l());
}

function notify(kind: UndoKind, label: string): void {
  notifier?.(kind, label);
}

/** Запомнить действие для отмены и повтора. Возвращает функцию отмены именно этого действия. */
export function armUndo(label: string, run: () => void, redo?: () => void): () => void {
  const entry: UndoEntry = { label, run, redo };
  undoStack.push(entry);
  if (undoStack.length > LIMIT) undoStack.shift();
  redoStack.length = 0;
  emit();
  return () => performUndo(entry);
}

function performUndo(entry: UndoEntry): void {
  const idx = undoStack.lastIndexOf(entry);
  if (idx < 0) return;
  undoStack.splice(idx, 1);
  entry.run();
  if (entry.redo) redoStack.push(entry);
  emit();
  notify('undo', entry.label);
}

/** Выполнить отмену последнего действия. Возвращает label или null. */
export function runUndo(): string | null {
  const entry = undoStack.pop();
  if (!entry) return null;
  entry.run();
  if (entry.redo) redoStack.push(entry);
  emit();
  notify('undo', entry.label);
  return entry.label;
}

/** Выполнить повтор отменённого действия. Возвращает label или null. */
export function runRedo(): string | null {
  const entry = redoStack.pop();
  if (!entry || !entry.redo) return null;
  entry.redo();
  undoStack.push(entry);
  emit();
  notify('redo', entry.label);
  return entry.label;
}

export function canUndo(): boolean {
  return undoStack.length > 0;
}

export function canRedo(): boolean {
  return redoStack.length > 0;
}

/** Подписка для UI (индикатор в шапке) */
export function subscribeUndo(fn: () => void): () => void {
  listeners.push(fn);
  return () => {
    const i = listeners.indexOf(fn);
    if (i >= 0) listeners.splice(i, 1);
  };
}

/** Уведомления об отмене/повторе (тост с кнопкой обратного действия) регистрирует App */
export function setUndoNotifier(fn: Notifier | null): void {
  notifier = fn;
}
