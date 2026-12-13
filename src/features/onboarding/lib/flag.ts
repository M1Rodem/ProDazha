const KEY = 'prodaza-onboarding-v1';

/** Показывали ли обучение при первом входе */
export function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // хранилище недоступно
  }
}
