import type { ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { markOnboardingSeen } from '../lib/flag';
import { Icon, type IconName } from '@/shared/ui/Icon';
import './onboarding.css';

const STEP_ICONS: IconName[] = ['gear', 'dash', 'cart', 'warehouse', 'trend', 'book'];

interface Props {
  open: boolean;
  onClose(): void;
}

/** Обучение при первом входе: 6 шагов торгового цикла */
export default function OnboardingModal({ open, onClose }: Props): ReactElement {
  const { t } = useI18n();
  const { visible, closing } = useModalLifecycle(open, onClose);

  function finish(): void {
    markOnboardingSeen();
    onClose();
  }

  if (!visible) return <></>;

  return (
    <div className={`modal-overlay ${closing ? 'closing' : ''}`} onClick={finish}>
      <div
        className={`modal onboarding ${closing ? 'closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="card-title">{t.onboarding.title}</div>
        <div className="muted" style={{ marginBottom: 14 }}>{t.onboarding.subtitle}</div>
        <div className="ob-steps">
          {t.onboarding.steps.map((s, i) => (
            <div className="ob-step" key={i}>
              <div className="ob-step-num">
                <Icon name={STEP_ICONS[i]} size={16} />
              </div>
              <div>
                <div className="ob-step-title">
                  {i + 1}. {s.title}
                </div>
                <div className="ob-step-text">{s.text}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="btn-row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn btn-accent" onClick={finish}>
            {t.onboarding.start}
          </button>
        </div>
      </div>
    </div>
  );
}
