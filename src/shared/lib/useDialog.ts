import { useEffect, useRef, type RefObject } from 'react';
import { isTopModal, pushModal, removeModal } from './modalStack';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Поведение модального окна: role="dialog" ставится на элемент, а хук даёт
 *  ловушку фокуса по Tab, закрытие по Escape (только для верхней модалки в стеке)
 *  и возврат фокуса на элемент, с которого модалку открыли. */
export function useDialog(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onClose?: () => void,
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const id = Symbol('modal');
    const prevFocus = document.activeElement as HTMLElement | null;
    pushModal({ id, onClose: () => onCloseRef.current?.() });

    const root = ref.current;
    if (root && !root.contains(document.activeElement)) {
      const candidates = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null,
      );
      const auto = candidates.find(
        (n) => n.hasAttribute('data-autofocus') || n.hasAttribute('autofocus'),
      );
      const target = auto ?? candidates[0] ?? root;
      if (target === root && !root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
      target.focus?.();
    }

    const onKey = (e: KeyboardEvent): void => {
      if (!isTopModal(id)) return;
      if (e.key === 'Escape') {
        if (!onCloseRef.current) return;
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const el = ref.current;
      if (!el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null || n === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const cur = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (cur === first || !el.contains(cur)) {
          e.preventDefault();
          last.focus();
        }
      } else if (cur === last || !el.contains(cur)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      removeModal(id);
      if (prevFocus && document.contains(prevFocus)) prevFocus.focus?.();
    };
  }, [active, ref]);
}
