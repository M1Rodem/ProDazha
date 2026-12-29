export interface ToastItem {
  id: number;
  text: string;
  /** время жизни в мс; 0 = висит пока не закроют */
  ttl: number;
  closing?: boolean;
  /** кнопка-действие внутри тоста (например «Отменить») */
  action?: { label: string; run(): void };
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
let listeners: Listener[] = [];
let seq = 0;
// таймеры автоскрытия: можно приостановить при наведении (pauseToast / resumeToast)
const timers = new Map<number, number>();
const startedAt = new Map<number, number>();
const remaining = new Map<number, number>();

function emit(): void {
  const snapshot = [...items];
  listeners.forEach((l) => l(snapshot));
}

function startTimer(id: number, ms: number): void {
  startedAt.set(id, Date.now());
  remaining.set(id, ms);
  const timer = window.setTimeout(() => {
    timers.delete(id);
    startedAt.delete(id);
    remaining.delete(id);
    dismiss(id);
  }, ms);
  timers.set(id, timer);
}

function clearTimer(id: number): void {
  const t = timers.get(id);
  if (t) window.clearTimeout(t);
  timers.delete(id);
  startedAt.delete(id);
  remaining.delete(id);
}

export function pauseToast(id: number): void {
  const t = timers.get(id);
  if (!t) return;
  window.clearTimeout(t);
  timers.delete(id);
  const left = Math.max(0, (remaining.get(id) ?? 0) - (Date.now() - (startedAt.get(id) ?? Date.now())));
  remaining.set(id, left);
}

export function resumeToast(id: number): void {
  if (timers.has(id)) return;
  const left = remaining.get(id);
  if (left == null) return;
  if (left <= 0) {
    clearTimer(id);
    dismiss(id);
    return;
  }
  startTimer(id, left);
}

export function dismiss(id: number): void {
  const item = items.find((t) => t.id === id);
  if (!item || item.closing) return;
  clearTimer(id);
  // плавное исчезновение: помечаем, убираем после анимации
  items = items.map((t) => (t.id === id ? { ...t, closing: true } : t));
  emit();
  window.setTimeout(() => {
    items = items.filter((t) => t.id !== id);
    emit();
  }, 180);
}

/**
 * Показать уведомление (правый верхний угол).
 * ttl — время жизни в мс (по умолчанию 2.8 с); ttl <= 0 — висит пока не закроют.
 * action — кнопка-действие внутри тоста (например «Отменить»).
 * Возвращает id тоста.
 */
export function toast(text: string, ttl = 2800, action?: { label: string; run(): void }): number {
  const id = ++seq;
  // всем тостам +20% времени жизни (и самоисчезающим, и с кнопкой действия)
  const life = ttl > 0 ? Math.round(ttl * 1.2) : ttl;
  items = [...items, { id, text, ttl: life, action }];
  emit();
  if (life > 0) startTimer(id, life);
  return id;
}

export function subscribe(listener: Listener): () => void {
  listeners.push(listener);
  listener([...items]);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}
