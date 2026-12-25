import { useState, type ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { markOnboardingSeen } from '../lib/flag';
import { Icon } from '@/shared/ui/Icon';
import './onboarding.css';

interface Props {
  open: boolean;
  onClose(): void;
  /** CTA-кнопка шага: закрыть обучение и открыть нужную вкладку */
  onGo(tab: string): void;
}

/** Обучение при первом входе: 5 шагов с переходом прямо на экран */
export default function OnboardingModal({ open, onClose, onGo }: Props): ReactElement {
  const { t } = useI18n();
  const { visible, closing } = useModalLifecycle(open, onClose);
  const [step, setStep] = useState(0);
  const steps = t.onboarding.steps;
  const last = step >= steps.length - 1;

  function finish(): void {
    markOnboardingSeen();
    onClose();
  }

  function finishAndGo(tab: string): void {
    markOnboardingSeen();
    onClose();
    onGo(tab);
  }

  if (!visible) return <></>;
  const current = steps[step];

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={finish}>
      <div
        className={`modal onboarding ${closing ? 'closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ob-progress mono">
          {steps.map((_, i) => (
            <i key={i} className={`ob-dot ${i === step ? 'on' : ''} ${i < step ? 'done' : ''}`} />
          ))}
          <span className="muted">{t.onboarding.stepOf(step + 1, steps.length)}</span>
        </div>
        <div className="card-title">{current.title}</div>
        <div className="ob-text">{current.text}</div>
        <div className="ob-hints">
          <span className="hint muted"><code>Ctrl+K</code> — {t.palette.hint}</span>
          <span className="hint muted"><code>Ctrl+Enter</code> — {t.onboarding.hintSubmit}</span>
          <span className="hint muted"><code>Ctrl+Z</code> — {t.onboarding.hintUndo}</span>
        </div>
        <div className="btn-row ob-actions">
          <span className="btn-row" style={{ gap: 8 }}>
            {step > 0 && (
              <button className="btn" onClick={() => setStep((s) => s - 1)}>
                {t.onboarding.back}
              </button>
            )}
            {!last && (
              <button className="btn btn-accent" onClick={() => setStep((s) => s + 1)}>
                {t.onboarding.next}
              </button>
            )}
            {last && (
              <button className="btn btn-accent" onClick={finish}>
                {t.onboarding.start}
              </button>
            )}
          </span>
          {current.ctaTab && (
            <button className="btn" onClick={() => finishAndGo(current.ctaTab as string)}>
              <Icon name="swap" size={14} /> {current.cta}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
