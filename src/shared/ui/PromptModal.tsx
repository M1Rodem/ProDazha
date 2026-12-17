import type { ReactElement } from 'react';

interface Props {
  /** Окно всегда смонтировано родителем (родительский useModalLifecycle держит его в DOM на время закрытия) */
  closing?: boolean;
  title: string;
  /** подпись поля ввода */
  label: string;
  value: string;
  onChange(v: string): void;
  /** подтверждение (кнопка «Сохранить» и Enter) */
  onOk(): void;
  /** отмена (кнопка, клик по фону, Escape) */
  onCancel(): void;
  okLabel: string;
  cancelLabel: string;
  hint?: string;
}

/** Переиспользуемая модалка с одним полем ввода (капитал, цель на день) */
export default function PromptModal({
  closing = false,
  title,
  label,
  value,
  onChange,
  onOk,
  onCancel,
  okLabel,
  cancelLabel,
  hint,
}: Props): ReactElement {
  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={onCancel}>
      <div
        className={`modal ${closing ? 'closing' : ''}`}
        style={{ width: 'min(480px, calc(100vw - 48px))' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-title">{title}</div>
        <label className="fld">
          <span>{label}</span>
          <input
            className="in mono"
            type="number"
            min={0}
            autoFocus
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onOk();
              if (e.key === 'Escape') onCancel();
            }}
          />
        </label>
        {hint && <div className="hint">{hint}</div>}
        <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button className="btn btn-accent" onClick={onOk}>
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
