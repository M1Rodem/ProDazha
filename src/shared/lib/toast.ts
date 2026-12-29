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

function emit(): void {
  const snapshot = [...items];
  listeners.forEach((l) => l(snapshot));
}

export function dismiss(id: number): void {
  const item = items.find((t) => t.id === id);
  if (!item || item.closing) return;
  // плавное исчезновение: помечаем, убираем после анимации
  items = items.map((t) => (t.id === id ? { ...t, closing: true } : t));
  emit();
  window.setTimeout(() => {
    items = items.filter((t) => t.id !== id);
    emit();
  }, 170);
}

/**
 * Показать уведомление (правый нижний угол).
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
  if (life > 0) window.setTimeout(() => dismiss(id), life);
  return id;
}

export function subscribe(listener: Listener): () => void {
  listeners.push(listener);
  listener([...items]);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}
