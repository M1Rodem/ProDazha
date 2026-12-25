/**
 * Разбор «живого» денежного ввода: то, как числа пишут в игровом чате.
 *  - суффиксы: 12к / 12k / 1.5кк / 1.5kk / 2м / 2m / 3млн / 800тыс
 *  - разделители разрядов: 12 500 / 12.500 / 12,500 / 12'500
 *  - десятичные: 12,5 / 12.5
 *  - выражения: 12000*3, 10000+2500, 30000/2, с унарным минусом
 * Возвращает null, если строку разобрать нельзя (вызывающий решает, что делать).
 */

const NUM_RE = /(\d+(?:[.,]\d+)?)(кк|kk|kк|кk|к|k|тыс\.?|млн|м|m)?/gi;

/** множители суффиксов «в народном» виде */
function suffixMul(suf: string | undefined): number {
  if (!suf) return 1;
  const s = suf.toLowerCase();
  if (s === 'к' || s === 'k') return 1e3;
  if (s === 'тыс' || s === 'тыс.') return 1e3;
  if (s === 'кк' || s === 'kk' || s === 'kк' || s === 'кk') return 1e6;
  if (s === 'м' || s === 'm' || s === 'млн') return 1e6;
  return 1;
}

type Token = { t: 'num'; v: number } | { t: 'op'; v: string };

function tokenize(src: string): Token[] | null {
  const out: Token[] = [];
  let rest = src;
  let guard = 0;
  while (rest.length > 0) {
    if (guard++ > 200) return null;
    // операторы и скобки
    const op = /^([+\-*/()])/.exec(rest);
    if (op) {
      out.push({ t: 'op', v: op[1] });
      rest = rest.slice(op[0].length);
      continue;
    }
    NUM_RE.lastIndex = 0;
    const m = NUM_RE.exec(rest);
    if (!m || m.index !== 0) return null;
    const num = Number(m[1].replace(',', '.'));
    if (!Number.isFinite(num)) return null;
    out.push({ t: 'num', v: num * suffixMul(m[2]) });
    rest = rest.slice(m[0].length);
  }
  return out;
}

/** Рекурсивный спуск: expr := term (('+'|'-') term)* ; term := unary (('*'|'/') unary)* */
function evalTokens(tokens: Token[]): number | null {
  let i = 0;
  const peek = (): Token | undefined => tokens[i];
  const eatOp = (ops: string[]): string | null => {
    const tk = peek();
    if (tk && tk.t === 'op' && ops.includes(tk.v)) {
      i += 1;
      return tk.v;
    }
    return null;
  };
  const unary = (): number | null => {
    const minus = eatOp(['-']);
    const plus = minus === null ? eatOp(['+']) : null;
    if (minus !== null || plus !== null) {
      const v = unary();
      if (v === null) return null;
      return minus !== null ? -v : v;
    }
    const tk = peek();
    if (!tk) return null;
    if (tk.t === 'op' && tk.v === '(') {
      i += 1;
      const v = expr();
      if (v === null || eatOp([')']) === null) return null;
      return v;
    }
    if (tk.t === 'num') {
      i += 1;
      return tk.v;
    }
    return null;
  };
  const term = (): number | null => {
    let left = unary();
    if (left === null) return null;
    for (;;) {
      const op = eatOp(['*', '/']);
      if (op === null) return left;
      const right = unary();
      if (right === null) return null;
      if (op === '*' ) left *= right;
      else {
        if (right === 0) return null;
        left /= right;
      }
    }
  };
  const expr = (): number | null => {
    let left = term();
    if (left === null) return null;
    for (;;) {
      const op = eatOp(['+', '-']);
      if (op === null) return left;
      const right = term();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
  };
  const value = expr();
  if (value === null || i !== tokens.length || !Number.isFinite(value)) return null;
  return value;
}

/** Разобрать денежную строку в число. null — не разобралось. */
export function parseMoneyInput(raw: string): number | null {
  let src = raw
    .replace(/[\s\u00A0\u202F'`]/g, '')
    .replace(/₽|\$|€|₴|₸/g, '')
    .replace(/руб\.?|р\.?$/gi, '');
  // игровой формат «16.000» — точка как разделитель разрядов, а не дробь
  if (/^-?\d{1,3}(?:\.\d{3})+$/.test(src)) src = src.replace(/\./g, '');
  src = src.replace(/,/g, '.');
  if (!src) return null;
  // допускаем только цифры, точку, операторы и скобки (суффиксы — буквы, их проверит токенайзер)
  if (!/^[\d.+\-*/()a-zа-яё.]+$/i.test(src)) return null;
  const tokens = tokenize(src);
  if (!tokens || tokens.length === 0) return null;
  return evalTokens(tokens);
}

/** Разбор целого количества (без денежных суффиксов, чтобы «3к» не путалось) */
export function parseQtyInput(raw: string): number | null {
  const n = parseMoneyInput(raw);
  if (n === null) return null;
  return Math.trunc(n);
}
