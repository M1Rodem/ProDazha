import { useEffect, useRef, useState } from 'react';

/** Плавное закрытие модалок: при open=false компонент остаётся в DOM на время
 *  анимации выхода (closing=true), затем размонтируется.
 *  Escape и ловушка фокуса — в useDialog (стек модалок). */
export function useModalLifecycle(open: boolean, ms = 190): { visible: boolean; closing: boolean } {
  const [visible, setVisible] = useState(open);
  const [closing, setClosing] = useState(false);
  const mounted = useRef(open);

  useEffect(() => {
    if (open) {
      mounted.current = true;
      setClosing(false);
      setVisible(true);
      return;
    }
    if (mounted.current) {
      mounted.current = false;
      setClosing(true);
      const t = setTimeout(() => {
        setVisible(false);
        setClosing(false);
      }, ms);
      return () => clearTimeout(t);
    }
  }, [open, ms]);

  return { visible, closing };
}
