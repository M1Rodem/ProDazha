/** Безопасное вычисление выражения калькулятора с × ÷ − + % √ */
export function evalExpr(expr: string): number | null {
  try {
    const js = expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/√(\d+(?:\.\d+)?)/g, 'Math.sqrt($1)')
      .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${js})`)() as number;
    if (!Number.isFinite(val)) return null;
    return Math.round(val * 100) / 100;
  } catch {
    return null;
  }
}

/** Процент как в обычном калькуляторе: 200+50 → 200+100, 200×50 → 200×0.5 */
export function percentExpr(expr: string): string {
  const m = /(\d+(?:\.\d+)?)$/.exec(expr);
  if (!m) return expr;
  const num = Number(m[1]);
  const before = expr.slice(0, m.index);
  const opMatch = /([+−\-×÷*/])\s*$/.exec(before);
  let replacement = num / 100;
  if (opMatch && (opMatch[1] === '+' || opMatch[1] === '-' || opMatch[1] === '−')) {
    const prevMatch = /(\d+(?:\.\d+)?)\s*$/.exec(before.slice(0, opMatch.index));
    const prev = prevMatch ? Number(prevMatch[1]) : 0;
    replacement = (prev * num) / 100;
  }
  return before + String(Math.round(replacement * 100) / 100);
}

/** ± меняет знак последнего числа в выражении */
export function toggleSignExpr(expr: string): string {
  const wrapped = /\(-(\d+(?:\.\d+)?)\)$/.exec(expr);
  if (wrapped) return expr.slice(0, wrapped.index) + wrapped[1];
  const m = /(\d+(?:\.\d+)?)$/.exec(expr);
  if (!m) return expr;
  return expr.slice(0, m.index) + `(-${m[1]})`;
}
