export interface ToastItem {
  id: number;
  text: string;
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
  items = items.filter((t) => t.id !== id);
  emit();
}

/** Показать уведомление в правом верхнем углу (исчезает само через 2.8 с) */
export function toast(text: string): void {
  const id = ++seq;
  items = [...items, { id, text }];
  emit();
  window.setTimeout(() => dismiss(id), 2800);
}

export function subscribe(listener: Listener): () => void {
  listeners.push(listener);
  listener([...items]);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}
