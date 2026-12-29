import { useEffect, useState, type ReactElement } from 'react';
import { dismiss, pauseToast, resumeToast, subscribe, type ToastItem } from '@/shared/lib/toast';

/** Стек уведомлений в правом верхнем углу (клик — закрыть) */
export default function Toasts(): ReactElement {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => subscribe(setItems), []);

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className={`toast ${t.closing ? 'closing' : ''}`}
          onClick={() => dismiss(t.id)}
          onMouseEnter={() => pauseToast(t.id)}
          onMouseLeave={() => resumeToast(t.id)}
        >
          <span className="toast-text">{t.text}</span>
          {t.action && !t.closing && (
            <button
              className="toast-action"
              onClick={(e) => {
                e.stopPropagation();
                t.action?.run();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          {t.ttl > 0 && !t.closing && (
            <i className="toast-bar" style={{ animationDuration: `${t.ttl}ms` }} />
          )}
        </div>
      ))}
    </div>
  );
}
