import { useEffect, useRef, useState } from 'react';

/** Плавное закрытие модалок: при open=false компонент остаётся в DOM на время
 *  анимации выхода (closing=true), затем размонтируется.
 *  onClose — опционально: Escape закрывает модалку тем же путём, что и клик мимо. */
export function useModalLifecycle(
  open: boolean,
  onClose?: () => void,
  ms = 190,
): { visible: boolean; closing: boolean } {
  const [visible, setVisible] = useState(open);
  const [closing, setClosing] = useState(false);
  const mounted = useRef(open);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!visible || !onCloseRef.current) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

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
