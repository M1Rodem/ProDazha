import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { useDialog } from '@/shared/lib/useDialog';
import { markOnboardingSeen } from '../lib/flag';
import { Icon } from '@/shared/ui/Icon';
import type { NavFocus } from '@/shared/lib/nav';
import './onboarding.css';

interface Props {
  open: boolean;
  onClose(): void;
  /** CTA-кнопка шага: закрыть обучение и открыть нужную вкладку */
  onGo(tab: string, focus?: NavFocus): void;
}

/** Обучение при первом входе: 7 шагов с переходом прямо на экран */
export default function OnboardingModal({ open, onClose, onGo }: Props): ReactElement {
  const { t } = useI18n();
  const { visible, closing } = useModalLifecycle(open);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, visible, onClose);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const goStep = (next: number): void => {
    setDir(next < step ? 'back' : 'fwd');
    setStep(next);
  };
  // при повторном открытии обучение начинается с первого шага
  useEffect(() => {
    if (open) {
      setStep(0);
      setDir('fwd');
    }
  }, [open]);
  const steps = t.onboarding.steps;
  const last = step >= steps.length - 1;

  function finish(): void {
    markOnboardingSeen();
    onClose();
  }

  function finishAndGo(tab: string, focus?: NavFocus): void {
    markOnboardingSeen();
    onClose();
    onGo(tab, focus);
  }

  if (!visible) return <></>;
  const current = steps[step];
  const isAddStep = step === 0;
  const isAddCta = isAddStep;

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={finish}>
      <div
        ref={ref}
        className={`modal onboarding ${closing ? 'closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t.onboarding.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ob-top">
          <div className={`ob-badge ${last ? 'done' : ''}`}>
            <Icon name="book" size={22} />
          </div>
          <div className="ob-top-text">
            <div className="ob-kicker">{t.onboarding.title}</div>
            <div className="ob-progress mono">
              {steps.map((_, i) => (
                <i key={i} className={`ob-dot ${i === step ? 'on' : ''} ${i < step ? 'done' : ''}`} />
              ))}
              <span className="ob-step">{t.onboarding.stepOf(step + 1, steps.length)}</span>
            </div>
          </div>
        </div>

        <div key={step} className={`ob-step-body ${dir === 'back' ? 'back' : 'fwd'}`}>
          <div className="ob-title">{current.title}</div>
          <div className="ob-text">{current.text}</div>

          {last && (
            <div className="ob-keys">
              {t.onboarding.hotkeys.map((h) => (
                <div className="ob-key" key={h.key}>
                  <kbd>{h.key}</kbd>
                  <span>{h.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ob-actions">
          <div className="ob-actions-side">
            {step > 0 && (
              <button className="btn" onClick={() => goStep(step - 1)}>
                {t.onboarding.back}
              </button>
            )}
            <button className="btn ob-skip-btn" onClick={finish}>
              <Icon name="close" size={13} /> {t.onboarding.skip}
            </button>
          </div>
          <div className="ob-actions-side">
            {!last && (
              <button
                className="btn btn-accent"
                data-autofocus
                onClick={() => goStep(step + 1)}
              >
                {t.onboarding.next}
              </button>
            )}
            {last && (
              <button className="btn btn-accent" onClick={finish}>
                {t.onboarding.start}
              </button>
            )}
            {current.ctaTab && (
              <button
                className="btn"
                onClick={() =>
                  finishAndGo(current.ctaTab as string, isAddStep ? { addItem: true } : undefined)
                }
              >
                <Icon name={isAddCta ? 'plus' : 'swap'} size={14} /> {current.cta}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
