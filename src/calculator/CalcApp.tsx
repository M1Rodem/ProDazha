import { useEffect, useState, type ReactElement } from 'react';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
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

const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'];

/** Отдельное окно: калькулятор + история вычислений и последних продаж */
export default function CalcApp(): ReactElement {
  const [expr, setExpr] = useState('');
  const [history, setHistory] = useState<CalcEntry[]>(loadHistory);
  const [tab, setTab] = useState<'calc' | 'sales'>('calc');
  const [sales, setSales] = useState<HistoryPoint[]>(loadSales);

  // живая синхронизация темы и сделок с основным окном (storage event)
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

  function press(k: string): void {
    if (k === '=') {
      try {
        // eslint-disable-next-line no-new-func
        const result = String(Math.round((Function(`"use strict"; return (${expr.replace(/×/g, '*').replace(/÷/g, '/')})`)() as number) * 100) / 100);
        if (!Number.isFinite(Number(result))) return;
        const entry: CalcEntry = { ts: Date.now(), expr, result };
        const list = [entry, ...history].slice(0, 40);
        setHistory(list);
        saveHistory(list);
        setExpr(result);
      } catch {
        // некорректное выражение — игнорируем
      }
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
    setExpr((s) => s + k);
  }

  function clearHistory(): void {
    setHistory([]);
    saveHistory([]);
  }

  return (
    <div className="calc-win">
      <div className="calc-tabs">
        <button className={`calc-tab ${tab === 'calc' ? 'active' : ''}`} onClick={() => setTab('calc')}>
          Калькулятор
        </button>
        <button className={`calc-tab ${tab === 'sales' ? 'active' : ''}`} onClick={() => setTab('sales')}>
          Продажи
        </button>
      </div>

      {tab === 'calc' && (
        <>
          <div className="calc-display mono">{expr || '0'}</div>
          <div className="calc-pad">
            {KEYS.map((k) => (
              <button
                key={k}
                className={`calc-key ${'÷×−+'.includes(k) ? 'op' : ''} ${k === '=' ? 'eq' : ''}`}
                onClick={() => press(k)}
              >
                {k}
              </button>
            ))}
            <button className="calc-key fn" onClick={() => press('C')}>
              C
            </button>
            <button className="calc-key fn" onClick={() => press('⌫')}>
              ⌫
            </button>
          </div>
          <div className="calc-history">
            <div className="calc-history-head">
              <span>История вычислений</span>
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
  );
}
