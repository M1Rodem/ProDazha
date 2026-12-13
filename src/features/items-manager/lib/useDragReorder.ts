import { useRef, useState, type RefObject, type MouseEvent as ReactMouseEvent } from 'react';
import { flushSync } from 'react-dom';

interface Params {
  listRef: RefObject<HTMLDivElement | null>;
  /** переставить предмет: from → to (dispatch в стор) */
  onMove(from: number, to: number): void;
}

/** Перетаскивание рядов мышкой: карточка-призрак летит за курсором (портал, клемп в границах
 *  модалки), ряды расступаются живой FLIP-перестановкой, у краёв списка — автоскролл. */
export function useDragReorder({ listRef, onMove }: Params) {
  const dragRef = useRef<{ id: string; index: number; grabY: number; h: number } | null>(null);
  const modalRectRef = useRef<DOMRect | null>(null);
  const scrollRaf = useRef(0);
  const lastY = useRef(0);
  const [dragId, setDragId] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [settling, setSettling] = useState(false);

  // строка под курсором → живой reorder с FLIP-анимацией расступания
  function hoverAt(clientY: number): void {
    const drag = dragRef.current;
    const list = listRef.current;
    if (!drag || !list) return;
    const rows = Array.from(list.querySelectorAll('.modal-row')) as HTMLElement[];
    let target = rows.length - 1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) {
        target = i;
        break;
      }
    }
    if (target === drag.index) return;
    // старые позиции рядов
    const oldTop = new Map<string, number>();
    rows.forEach((r) => {
      const id = r.dataset.id;
      if (id) oldTop.set(id, r.getBoundingClientRect().top);
    });
    flushSync(() => onMove(drag.index, target));
    drag.index = target;
    // FLIP: ряды плавно доезжают до новых мест
    const fresh = Array.from(list.querySelectorAll('.modal-row')) as HTMLElement[];
    fresh.forEach((r) => {
      const id = r.dataset.id;
      if (!id || !oldTop.has(id)) return;
      const delta = oldTop.get(id)! - r.getBoundingClientRect().top;
      if (Math.abs(delta) < 1) return;
      r.style.transition = 'none';
      r.style.transform = `translateY(${delta}px)`;
      void r.offsetHeight;
      r.style.transition = '';
      r.style.transform = '';
    });
  }

  function ensureScrollLoop(): void {
    if (scrollRaf.current === 0) scrollRaf.current = requestAnimationFrame(scrollTick);
  }

  // автоскролл списка у краёв
  function scrollTick(): void {
    const list = listRef.current;
    const drag = dragRef.current;
    if (!list || !drag) {
      scrollRaf.current = 0;
      return;
    }
    const rect = list.getBoundingClientRect();
    let s = 0;
    if (lastY.current < rect.top + 34) s = -8;
    else if (lastY.current > rect.bottom - 34) s = 8;
    if (s !== 0) {
      list.scrollTop += s;
      hoverAt(lastY.current);
    }
    scrollRaf.current = requestAnimationFrame(scrollTick);
  }

  function onGripMouseDown(e: ReactMouseEvent, id: string, index: number): void {
    e.preventDefault();
    const row = (e.currentTarget as HTMLElement).closest('.modal-row');
    if (!row) return;
    const rect = row.getBoundingClientRect();
    modalRectRef.current = row.closest('.modal')?.getBoundingClientRect() ?? null;
    dragRef.current = { id, index, grabY: e.clientY - rect.top, h: rect.height };
    setDragId(id);
    setGhost({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
    document.body.classList.add('is-dragging');
    ensureScrollLoop();

    function onMove(ev: MouseEvent): void {
      lastY.current = ev.clientY;
      const drag = dragRef.current;
      if (!drag) return;
      // призрак не выходит за границы модалки
      let y = ev.clientY - drag.grabY;
      const m = modalRectRef.current;
      if (m) y = Math.max(m.top, Math.min(m.bottom - drag.h, y));
      setGhost((g) => (g ? { ...g, y } : g));
      hoverAt(ev.clientY);
    }

    function onUp(): void {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.classList.remove('is-dragging');
      if (scrollRaf.current) {
        cancelAnimationFrame(scrollRaf.current);
        scrollRaf.current = 0;
      }
      const drag = dragRef.current;
      if (!drag) return;
      // ghost плавно доезжает до своего места в списке
      const rows = Array.from(listRef.current?.querySelectorAll('.modal-row') ?? []);
      const row = rows[drag.index];
      if (row) {
        const r = row.getBoundingClientRect();
        setGhost((g) => (g ? { ...g, x: r.left, y: r.top } : g));
      }
      setSettling(true);
      window.setTimeout(() => {
        setDragId(null);
        setGhost(null);
        setSettling(false);
        dragRef.current = null;
      }, 300);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  return { dragId, ghost, settling, onGripMouseDown };
}
