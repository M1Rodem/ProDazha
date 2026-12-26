/** Поиск по строке: все слова запроса должны найтись (в любом порядке).
 *  Допускается одна опечатка (лишняя/пропущенная/заменённая буква) в словах от 5 букв:
 *  «поддержкать» найдёт «поддержать». */

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  if (i < a.length || j < b.length) edits += 1;
  return edits <= 1;
}

export function matchesSearch(haystack: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = haystack.toLowerCase();
  if (hay.includes(q)) return true;
  const words = hay.split(/[^a-zа-яё0-9]+/i).filter(Boolean);
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every(
    (tok) =>
      hay.includes(tok) || (tok.length >= 5 && words.some((w) => withinOneEdit(w, tok))),
  );
}
