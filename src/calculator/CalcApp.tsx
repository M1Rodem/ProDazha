import { useEffect, useState, type ReactElement } from 'react';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from '@/shared/ui/Icon';
import { CALC_HISTORY_KEY, STATE_KEY } from '@/shared/lib/storage-keys';
import './calc.css';

interface CalcEntry {
  ts: number;
  expr: string;
  result: string;
}

interface HistoryPoint {
  ts: number;
  name: string;
  qty: number;
  net: number;
}

const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '±', '0', '.', '=', '%', '√', 'C', '⌫'];

/** Применить тему из состояния основного окна (localStorage общий) */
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

function loadSales(): HistoryPoint[] {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return [];
    const deals = (JSON.parse(raw) as { deals?: Array<{ kind: string; itemName: string; qty: number; got: number; ts: number }> }).deals ?? [];
    return deals
      .filter((d) => d.kind !== 'buy' && d.got > 0)
      .slice(0, 12)
      .map((d) => ({ ts: d.ts, name: d.itemName, qty: d.qty, net: d.got }));
  } catch {
    return [];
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

const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

/** Отдельное окно: калькулятор (клавиатура + функции) + история (боковая панель) + продажи */
export default function CalcApp(): ReactElement {
  const [expr, setExpr] = useState('');
  const [history, setHistory] = useState<CalcEntry[]>(loadHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tab, setTab] = useState<'calc' | 'sales'>('calc');
  const [sales, setSales] = useState<HistoryPoint[]>(loadSales);

  useEffect(() => {
    applyTheme();
    const onStorage = (e: StorageEvent): void => {
      if (e.key === STATE_KEY) {
        applyTheme();
        setSales(loadSales());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // клавиатура: цифры, операторы, Enter = «=», Backspace, Escape — очистка
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (tab !== 'calc') return;
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === '.' || e.key === ',') press('.');
      else if (e.key === '+') press('+');
      else if (e.key === '-') press('−');
      else if (e.key === '*') press('×');
      else if (e.key === '/') press('÷');
      else if (e.key === 'Enter') press('=');
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Delete' || e.key === 'Escape') press('C');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expr, history, tab]);

  function press(k: string): void {
    if (k === '=') {
      const result = evalExpr(expr);
      if (result === null) return;
      const entry: CalcEntry = { ts: Date.now(), expr, result: nf.format(result) };
      const list = [entry, ...history].slice(0, 40);
      setHistory(list);
      saveHistory(list);
      setExpr(nf.format(result));
      return;
    }
    if (k === 'C') {
      setExpr('');
      return;
    }
    if (k === '⌫') {
      setExpr((s) => s.slice(0, -1));
      return;
    }
    if (k === '±') {
      setExpr((s) => (s.startsWith('−') ? s.slice(1) : '−' + s));
      return;
    }
    if (k === '%') {
      setExpr((s) => s + '%');
      return;
    }
    if (k === '√') {
      try {
        const v = Function(`"use strict"; return (${expr.replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/')})`)() as number;
        setExpr(String(Math.round(Math.sqrt(Math.max(0, v)) * 100) / 100));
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

  return (
    <div className={`calc-win ${historyOpen ? 'with-history' : ''}`}>
      <div className="calc-main">
        <div className="calc-top">
          <div className="calc-tabs">
            <button className={`calc-tab ${tab === 'calc' ? 'active' : ''}`} onClick={() => setTab('calc')}>
              Калькулятор
            </button>
            <button className={`calc-tab ${tab === 'sales' ? 'active' : ''}`} onClick={() => setTab('sales')}>
              Продажи
            </button>
          </div>
          <button
            className={`icon-btn calc-history-btn ${historyOpen ? 'active' : ''}`}
            title="История вычислений"
            onClick={() => setHistoryOpen((v) => !v)}
          >
            <Icon name="book" size={15} />
          </button>
        </div>

        {tab === 'calc' && (
          <>
            <div className="calc-display mono">{expr || '0'}</div>
            <div className="calc-pad">
              {KEYS.map((k) => (
                <button
                  key={k}
                  className={`calc-key ${'÷×−+='.includes(k) ? 'op' : ''} ${k === '=' ? 'eq' : ''} ${'±%√C⌫'.includes(k) ? 'fn' : ''}`}
                  onClick={() => press(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'sales' && (
          <div className="calc-sales">
            {sales.length === 0 && <div className="calc-history-empty">Продаж пока нет</div>}
            {sales.map((s) => (
              <div key={s.ts} className="calc-sale-row">
                <span className="calc-sale-name">{s.name}</span>
                <span className="calc-sale-sum mono">
                  {s.qty} шт · {new Intl.NumberFormat('ru-RU').format(Math.round(s.net))} ₽
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* боковая панель истории */}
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
