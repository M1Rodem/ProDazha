import { useEffect, useState, type ReactElement } from 'react';
import { getCurrentWindow, LogicalSize } from '@tauri-apps/api/window';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from '@/shared/ui/Icon';
import { CALC_HISTORY_KEY, STATE_KEY } from '@/shared/lib/storage-keys';
import './calc.css';

interface CalcEntry {
  ts: number;
  expr: string;
  result: string;
}

const BASE_W = 380;
const WIDE_W = 620;
const WIN_H = 520;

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

const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

/** Отдельное окно: калькулятор в стиле iPhone (клавиатура, функции) + выдвижная история */
export default function CalcApp(): ReactElement {
  const [expr, setExpr] = useState('');
  const [history, setHistory] = useState<CalcEntry[]>(loadHistory);
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    applyTheme();
    const onStorage = (e: StorageEvent): void => {
      if (e.key === STATE_KEY) applyTheme();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // клавиатура: цифры, операторы, Enter = «=», Backspace, Escape — AC
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === '+') press('+');
      else if (e.key === '-') press('−');
      else if (e.key === '*') press('×');
      else if (e.key === '/') press('÷');
      else if (e.key === 'Enter') press('=');
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Delete' || e.key === 'Escape') press('AC');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expr, history]);

  function toggleHistory(): void {
    const next = !historyOpen;
    setHistoryOpen(next);
    void getCurrentWindow().setSize(new LogicalSize(next ? WIDE_W : BASE_W, WIN_H));
  }

  function press(k: string): void {
    if (k === '=') {
      const result = evalExpr(expr);
      if (result === null) return;
      const shown = nf.format(result);
      const entry: CalcEntry = { ts: Date.now(), expr, result: shown };
      const list = [entry, ...history].slice(0, 40);
      setHistory(list);
      saveHistory(list);
      setExpr(shown);
      return;
    }
    if (k === 'AC') {
      setExpr('');
      return;
    }
    if (k === '⌫') {
      setExpr((s) => s.slice(0, -1));
      return;
    }
    if (k === '±') {
      setExpr((s) => (s.startsWith('−') ? s.slice(1) : s === '' ? s : '−' + s));
      return;
    }
    if (k === '%') {
      try {
        const v = Function(`"use strict"; return (${expr.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/')})`)() as number;
        setExpr(String(Math.round(v * 100) / 100));
      } catch {
        // некорректное выражение — игнорируем
      }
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
        <div className="calc-top">
          <button
            className={`calc-icon-btn ${historyOpen ? 'active' : ''}`}
            title="История вычислений"
            onClick={toggleHistory}
          >
            <Icon name="book" size={18} />
          </button>
          <button className="calc-icon-btn current" title="Калькулятор">
            <Icon name="calc" size={18} />
          </button>
        </div>

        <div className="calc-screen">
          <div className="calc-expr mono">{expr || '0'}</div>
          <div className="calc-result mono">{preview === null ? '—' : nf.format(preview)}</div>
        </div>

        <div className="calc-pad">
          {KEYS.flat().map((k, i) => (
            <button
              key={`${k}-${i}`}
              className={`calc-key ${'÷×−+'.includes(k) ? 'op' : ''} ${'⌫AC%±'.includes(k) ? 'fn' : ''} ${k === '=' ? 'eq' : ''}`}
              onClick={() => press(k)}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      {historyOpen && (
        <div className="calc-side">
          <div className="calc-side-head">
            <span>История</span>
            {history.length > 0 && (
              <button className="calc-clear" onClick={clearHistory}>
                Очистить
              </button>
            )}
          </div>
          {history.length === 0 && <div className="calc-history-empty">Пусто — считай, истории нужны деньги</div>}
          {history.map((h) => (
            <div
              key={h.ts}
              className="calc-history-row"
              title="Клик — скопировать результат"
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
