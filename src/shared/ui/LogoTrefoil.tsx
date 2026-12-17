import type { ReactElement } from 'react';

/**
 * Знак радиации — точная векторная копия иконки приложения.
 * Монокром: наследует цвет (currentColor) → подстраивается под тему и акцент.
 * Геометрия: центр 512, лепестки R190→R430, ядро r120 (как в icon-source.svg).
 */
export function LogoTrefoil({ size = 24, className }: { size?: number; className?: string }): ReactElement {
  return (
    <svg
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden
    >
      <g className="logo-blades">
        <path d="M 297 139.6 A 430 430 0 0 1 727 139.6 L 607 347.5 A 190 190 0 0 0 417 347.5 Z" />
        <path d="M 942 512 A 430 430 0 0 1 727 884.4 L 607 676.5 A 190 190 0 0 0 702 512 Z" />
        <path d="M 297 884.4 A 430 430 0 0 1 82 512 L 322 512 A 190 190 0 0 0 417 676.5 Z" />
      </g>
      <circle cx="512" cy="512" r="120" />
    </svg>
  );
}
