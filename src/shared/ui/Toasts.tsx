import { useEffect, useState, type ReactElement } from 'react';
import { dismiss, subscribe, type ToastItem } from '@/shared/lib/toast';

/** Стек уведомлений в правом верхнем углу (клик — закрыть) */
export default function Toasts(): ReactElement {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => subscribe(setItems), []);

  return (
    <div className="toast-stack">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.closing ? 'closing' : ''}`} onClick={() => dismiss(t.id)}>
          {t.text}
          {t.ttl > 0 && !t.closing && (
            <i className="toast-bar" style={{ animationDuration: `${t.ttl}ms` }} />
          )}
        </div>
      ))}
    </div>
  );
}
