import { useEffect } from 'react';
import { scrollBehavior } from '@/shared/lib/motion';

interface Options {
  /** id цели; undefined — перехода нет */
  focusKey?: string;
  /** сообщить наверх, что фокус отработал */
  onFocused?(): void;
  /** селектор целевого ряда по id */
  css(id: string): string;
  /** класс подсветки */
  className: string;
  /** true — класс не снимается после подсветки (у цели есть входная stagger-анимация:
   *  снятие класса вернуло бы её и ряд мигнул бы заново) */
  keep?: boolean;
}

/** Переход с другой вкладки: плавный скролл к целевому ряду и подсветка акцентом */
export function useFocusScroll({ focusKey, onFocused, css, className, keep = false }: Options): void {
  useEffect(() => {
    if (!focusKey) return;
    const el = document.querySelector<HTMLElement>(css(focusKey));
    if (!el) {
      onFocused?.();
      return;
    }
    el.scrollIntoView({ block: 'center', behavior: scrollBehavior() });
    el.classList.add(className);
    const timer = window.setTimeout(() => {
      if (!keep) el.classList.remove(className);
      onFocused?.();
    }, 1600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);
}
