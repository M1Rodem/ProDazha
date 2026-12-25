import { parseMoneyInput } from './money';

/** Строка, распознанная из вставленного текста (сообщение продавца в чате) */
export interface ParsedDealLine {
  name: string;
  price: number | null;
  qty: number;
  raw: string;
}

export interface ParsedBuyRow {
  itemId: string;
  name: string;
  price: number;
  qty: number;
}

export interface ParseDealResult {
  rows: ParsedBuyRow[];
  unmatched: string[];
}

const MONEY_RE =
  /(\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?:\s)?(кк|kk|kк|кk|к|k|тыс\.?|млн|м|m)?/gi;
const QTY_MARK_RE = /(?:^|[\s,])(?:x|х|×|\*)\s*(\d{1,6})\b/i;
const QTY_WORD_RE = /(\d{1,6})\s*(?:шт\.?|штук[аи]?|pcs|pc)\b/i;

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Слова, которые встречаются почти в каждом названии и потому не помогают поиску */
const STOP_WORDS = new Set(['подарок', 'подарки', 'предмет', 'вещь', 'шт', 'штука']);

/** Разобрать одну строку: название, цена, количество */
export function parseDealLine(raw: string): ParsedDealLine {
  let s = raw.replace(/\u00A0/g, ' ').trim();
  let qty = 1;
  let qtyFound = false;

  const qtyMark = QTY_MARK_RE.exec(s);
  if (qtyMark) {
    qty = Number(qtyMark[1]) || 1;
    qtyFound = true;
    s = s.replace(qtyMark[0], ' ');
  } else {
    const qtyWord = QTY_WORD_RE.exec(s);
    if (qtyWord) {
      qty = Number(qtyWord[1]) || 1;
      qtyFound = true;
      s = s.replace(qtyWord[0], ' ');
    }
  }

  MONEY_RE.lastIndex = 0;
  const tokens: Array<{ text: string; value: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = MONEY_RE.exec(s))) {
    const value = parseMoneyInput(m[0]);
    if (value === null) continue;
    tokens.push({ text: m[0], value });
  }

  let price: number | null = null;
  if (tokens.length === 1) {
    price = tokens[0].value;
  } else if (tokens.length >= 2) {
    const first = tokens[0];
    const last = tokens[tokens.length - 1];
    if (!qtyFound && Number.isInteger(last.value) && last.value <= 9999 && last.value < first.value) {
      // «Огромный 12000 3» — цена, затем количество
      price = first.value;
      qty = last.value;
      qtyFound = true;
    } else {
      price = last.value;
    }
  }

  const name = s
    .replace(MONEY_RE, ' ')
    .replace(/\b(?:по|за|шт|штук[аи]?|pcs|pc|цена|price)\b/gi, ' ')
    .replace(/[—–\-:|;,()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return { name, price, qty, raw };
}

/** Сопоставить название с позицией прайса (устойчиво к порядку слов и регистру) */
export function matchItemId(name: string, items: Array<{ id: string; name: string }>): string | null {
  const n = norm(name);
  if (!n) return null;

  const exact = items.find((i) => norm(i.name) === n);
  if (exact) return exact.id;

  const partial = items.filter((i) => {
    const iname = norm(i.name);
    return iname.includes(n) || n.includes(iname);
  });
  if (partial.length > 0) {
    partial.sort((a, b) => norm(b.name).length - norm(a.name).length);
    return partial[0].id;
  }

  // по словам: длинные значимые слова весят больше
  const words = n.split(' ').filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  let best: { id: string; score: number } | null = null;
  for (const i of items) {
    const iname = norm(i.name);
    let score = 0;
    for (const w of words) if (iname.includes(w)) score += w.length;
    if (score > 0 && (!best || score > best.score)) best = { id: i.id, score };
  }
  return best?.id ?? null;
}

/** Разобрать многострочный текст: строки, разделённые переносом или «;» */
export function parseDealText(
  text: string,
  items: Array<{ id: string; name: string }>,
): ParseDealResult {
  const lines = text
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const rows: ParsedBuyRow[] = [];
  const unmatched: string[] = [];
  const byItem = new Map<string, ParsedBuyRow>();

  for (const line of lines) {
    const parsed = parseDealLine(line);
    if (parsed.price === null || parsed.price <= 0) {
      unmatched.push(line);
      continue;
    }
    const id = matchItemId(parsed.name, items);
    if (!id) {
      unmatched.push(parsed.name || line);
      continue;
    }
    const item = items.find((i) => i.id === id);
    const existing = byItem.get(id);
    if (existing) {
      existing.qty += parsed.qty;
      existing.price = parsed.price;
    } else {
      const row: ParsedBuyRow = {
        itemId: id,
        name: item?.name ?? parsed.name,
        price: parsed.price,
        qty: parsed.qty,
      };
      byItem.set(id, row);
      rows.push(row);
    }
  }

  return { rows, unmatched };
}
