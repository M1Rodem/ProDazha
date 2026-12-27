/** Стек открытых модалок: Escape и ловушка фокуса работают только у верхней */
interface ModalEntry {
  id: symbol;
  onClose?: () => void;
}

const stack: ModalEntry[] = [];

export function pushModal(entry: ModalEntry): void {
  stack.push(entry);
}

export function removeModal(id: symbol): void {
  const i = stack.findIndex((m) => m.id === id);
  if (i >= 0) stack.splice(i, 1);
}

export function isTopModal(id: symbol): boolean {
  return stack.length > 0 && stack[stack.length - 1].id === id;
}
