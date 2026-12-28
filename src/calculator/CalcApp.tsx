import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from '@/shared/ui/Icon';
import { CALC_HISTORY_KEY, LANG_KEY, STATE_KEY } from '@/shared/lib/storage-keys';
import { ru, type Dictionary } from '@/shared/i18n/ru';
import './calc.css';

type CalcLang = 'ru' | 'en';

function readLang(): CalcLang {
  try {
    return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ru';
  } catch {
    return 'ru';
  }
}

interface CalcEntry {
  ts: number;
  expr: string;
  result: string;
}

const BASE_W = 420;
const WIDE_W = 660;
const WIN_H = 560;

function applyTheme(): void {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return;
    const settings = (JSON.parse(raw) as { settings?: { theme?: string; accent?: string } }).settings;
    if (settings?.theme) document.documentElement.dataset.theme = settings.theme;
    if (settings?.accent) document.documentElement.dataset.accent = settings.accent;
  } catch {
    // без темы — дефолтная
  }
}

function loadHistory(): CalcEntry[] {
  try {
    const raw = localStorage.getItem(CALC_HISTORY_KEY);
    const list = raw ? (JSON.parse(raw) as CalcEntry[]) : [];
    return Array.isArray(list) ? list.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveHistory(list: CalcEntry[]): void {
  try {
    localStorage.setItem(CALC_HISTORY_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // хранилище недоступно — история только в сессии
  }
}

/** Безопасно вычислить выражение с × ÷ − + % √ */
function evalExpr(expr: string): number | null {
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

const KEYS: string[][] = [
  ['⌫', 'AC', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['±', '0', '.', '='],
];

/** Отдельное окно: калькулятор в стиле iPhone (клавиатура, функции) + выдвижная история */
export default function CalcApp(): ReactElement {
  const [expr, setExpr] = useState('');
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [history, setHistory] = useState<CalcEntry[]>(loadHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [lang, setLang] = useState<CalcLang>(readLang);
  const [enDict, setEnDict] = useState<Dictionary | null>(null);
  const t = lang === 'en' && enDict ? enDict : ru;

  // английский словарь грузится отдельным чанком только при EN-интерфейсе
  useEffect(() => {
    if (lang !== 'en' || enDict) return;
    let cancelled = false;
    void import('@/shared/i18n/en').then((m) => {
      if (!cancelled) setEnDict(m.en);
    });
    return () => {
      cancelled = true;
    };
  }, [lang, enDict]);

  // окно закрывается само, когда пользователь вернулся в приложение (renderer не висит в памяти)
  useEffect(() => {
    let focusedOnce = false;
    const un = getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (focused) focusedOnce = true;
      else if (focusedOnce) void getCurrentWindow().close();
    });
    return () => {
      void un.then((f) => f());
    };
  }, []);
  // формат чисел зависит от языка: ru-RU → «1 234,56», en → «1,234.56»
  const nf = useMemo(
    () => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU', { maximumFractionDigits: 2 }),
    [lang],
  );

  useEffect(() => {
    applyTheme();
    const onStorage = (e: StorageEvent): void => {
      if (e.key === STATE_KEY) applyTheme();
      if (e.key === LANG_KEY) setLang(readLang());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // заголовок окна и lang документа — по выбранному языку
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.calculator.title;
    void getCurrentWindow()
      .setTitle(t.calculator.title)
      .catch(() => {
        // окно могло быть уже закрыто
      });
  }, [lang, t]);

  // клавиатура: цифры, операторы, Enter = «=», Backspace, Escape — AC
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === '+') press('+');
      else if (e.key === '-') press('−');
      else if (e.key === '*') press('×');
      else if (e.key === '/') press('÷');
      else if (e.key === '%') press('%');
      else if (e.key === 'Enter') press('=');
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Delete' || e.key === 'Escape') press('AC');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expr, history, justEvaluated]);

  function toggleHistory(): void {
    const next = !historyOpen;
    setHistoryOpen(next);
    void getCurrentWindow().setSize(new LogicalSize(next ? WIDE_W : BASE_W, WIN_H));
  }

  /** Процент как в обычном калькуляторе: 200+50% = 300, 200×50% = 100, 50% = 0.5 */
  function applyPercent(): void {
    const m = /(\d+(?:\.\d+)?)$/.exec(expr);
    if (!m) return;
    const num = Number(m[1]);
    const before = expr.slice(0, m.index);
    const opMatch = /([+−\-×÷*/])\s*$/.exec(before);
    let replacement = num / 100;
    if (opMatch && (opMatch[1] === '+' || opMatch[1] === '-' || opMatch[1] === '−')) {
      const prevMatch = /(\d+(?:\.\d+)?)\s*$/.exec(before.slice(0, opMatch.index));
      const prev = prevMatch ? Number(prevMatch[1]) : 0;
      replacement = (prev * num) / 100;
    }
    setExpr(before + String(Math.round(replacement * 100) / 100));
  }

  /** ± меняет знак последнего числа в выражении */
  function toggleSign(): void {
    const wrapped = /\(-(\d+(?:\.\d+)?)\)$/.exec(expr);
    if (wrapped) {
      setExpr(expr.slice(0, wrapped.index) + wrapped[1]);
      return;
    }
    const m = /(\d+(?:\.\d+)?)$/.exec(expr);
    if (!m) return;
    setExpr(expr.slice(0, m.index) + `(-${m[1]})`);
  }

  function press(k: string): void {
    const isOp = ['+', '−', '×', '÷'].includes(k);
    const isDigit = (k >= '0' && k <= '9') || k === '.';

    if (k === 'AC') {
      setExpr('');
      setJustEvaluated(false);
      return;
    }
    if (k === '⌫') {
      if (justEvaluated) {
        setExpr('');
        setJustEvaluated(false);
      } else {
        setExpr((s) => s.slice(0, -1));
      }
      return;
    }
    if (k === '±') {
      toggleSign();
      return;
    }
    if (k === '%') {
      applyPercent();
      setJustEvaluated(false);
      return;
    }
    if (k === '=') {
      const result = evalExpr(expr);
      if (result === null) return;
      const shown = nf.format(result);
      const entry: CalcEntry = { ts: Date.now(), expr, result: shown };
      const list = [entry, ...history].slice(0, 40);
      setHistory(list);
      saveHistory(list);
      // результат храним как обычное число — чтобы можно было продолжать вычисления
      setExpr(String(result));
      setJustEvaluated(true);
      return;
    }
    if (isDigit && justEvaluated) {
      setExpr(k === '.' ? '0.' : k);
      setJustEvaluated(false);
      return;
    }
    if (isOp && justEvaluated) {
      setExpr((s) => s + k);
      setJustEvaluated(false);
      return;
    }
    setExpr((s) => s + k);
  }

  function clearHistory(): void {
    setHistory([]);
    saveHistory([]);
  }

  const preview = evalExpr(expr);

  return (
    <div className={`calc-win ${historyOpen ? 'with-history' : ''}`}>
      <div className="calc-main">
        <div className="calc-screen">
          <div className="calc-expr mono">
            {expr ? (justEvaluated ? nf.format(Number(expr)) : expr) : '0'}
          </div>
          <div className="calc-result mono">{preview === null ? '—' : nf.format(preview)}</div>
        </div>

        <div className="calc-pad">
          {KEYS.flat().map((k, i) => (
            <button
              key={`${k}-${i}`}
              className={`calc-key ${'÷×−+'.includes(k) ? 'op' : ''} ${'⌫AC%±'.includes(k) ? 'fn' : ''} ${k === '=' ? 'eq' : ''}`}
              aria-label={k === '⌫' ? t.calculator.clear : k}
              onClick={() => press(k)}
            >
              {k === '⌫' ? <Icon name="backspace" size={20} /> : k}
            </button>
          ))}
        </div>

        <button
          className={`btn calc-history-toggle ${historyOpen ? 'active' : ''}`}
          onClick={toggleHistory}
        >
          <Icon name="book" size={16} /> {t.calculator.history}
        </button>
      </div>

      {historyOpen && (
        <div className="calc-side">
          <div className="calc-side-head">
            <span>{t.calculator.history}</span>
            {history.length > 0 && (
              <button className="calc-clear" onClick={clearHistory}>
                {t.calculator.clear}
              </button>
            )}
          </div>
          {history.length === 0 && (
            <div className="calc-history-empty">{t.calculator.empty}</div>
          )}
          {history.map((h) => (
            <div
              key={h.ts}
              className="calc-history-row"
              title={t.calculator.copyHint}
              onClick={() => void writeText(h.result)}
            >
              <span className="mono">{h.expr}</span>
              <b className="mono">= {h.result}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
