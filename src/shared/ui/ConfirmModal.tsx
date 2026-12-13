import type { ReactElement } from 'react';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import './confirm-modal.css';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm(): void;
  onCancel(): void;
}

/** Стилизованное предупреждение вместо системного confirm */
export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  onConfirm,
  onCancel,
}: Props): ReactElement {
  const { visible, closing } = useModalLifecycle(open);
  if (!visible) return <></>;

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={onCancel}>
      <div
        className={`modal confirm-modal ${closing ? 'closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="confirm-title">{title}</div>
        <div className="confirm-message">{message}</div>
        <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button className="btn btn-danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
