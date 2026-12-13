import { ONBOARDING_KEY } from '@/shared/lib/storage-keys';

/** Показывали ли обучение при первом входе */
export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // хранилище недоступно
  }
}
