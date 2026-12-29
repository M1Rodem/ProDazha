/** Единая проверка «можно ли анимировать» для JS-движения.
 *  Учитывает настройку приложения «Плавные анимации» и системный prefers-reduced-motion. */
export function motionOff(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.dataset.motion === 'off') return true;
  return (
    typeof matchMedia !== 'undefined' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** ScrollBehavior для scrollIntoView: 'smooth' только когда анимации включены. */
export function scrollBehavior(): ScrollBehavior {
  return motionOff() ? 'auto' : 'smooth';
}
