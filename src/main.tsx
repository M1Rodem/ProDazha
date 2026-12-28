import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import { LANG_KEY, STATE_KEY } from '@/shared/lib/storage-keys';
import './app/styles/index.css';

// тема и язык применяются до первого рендера — без вспышки тёмной темы / чужого языка
try {
  const raw = localStorage.getItem(STATE_KEY);
  const settings = raw
    ? (JSON.parse(raw) as { settings?: { theme?: string; accent?: string } }).settings
    : null;
  if (settings?.theme) document.documentElement.dataset.theme = settings.theme;
  if (settings?.accent) document.documentElement.dataset.accent = settings.accent;
  document.documentElement.lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ru';
} catch {
  // хранилище недоступно — дефолтная тема
}

/** Язык фатального экрана — по сохранённому выбору (без загрузки словарей) */
function fatalText(): { title: string; promise: string; render: string; hint: string } {
  let en = false;
  try {
    en = localStorage.getItem(LANG_KEY) === 'en';
  } catch {
    en = false;
  }
  return en
    ? {
        title: 'Interface error',
        promise: 'Interface error (promise)',
        render: 'Render error',
        hint: 'Take a screenshot of this screen and send it to the developer.',
      }
    : {
        title: 'Ошибка интерфейса',
        promise: 'Ошибка интерфейса (promise)',
        render: 'Ошибка отрисовки',
        hint: 'Сделай скрин этого экрана и отправь разработчику.',
      };
}

/** Чёрный экран вместо молчаливого падения: любая ошибка — видна на экране */
function showFatal(title: string, detail: string): void {
  const el = document.getElementById('fatal');
  if (!el) return;
  const f = fatalText();
  el.style.display = 'block';
  el.replaceChildren();
  const h = document.createElement('div');
  h.style.cssText = 'font-size:18px;font-weight:700;margin-bottom:10px';
  h.textContent = title;
  const pre = document.createElement('pre');
  pre.style.cssText = 'white-space:pre-wrap;font-size:12px;color:#f87171;user-select:text';
  pre.textContent = detail;
  const hint = document.createElement('div');
  hint.style.cssText = 'color:#96a19b;font-size:12px';
  hint.textContent = f.hint;
  el.append(h, pre, hint);
}

window.addEventListener('error', (e) => {
  const f = fatalText();
  showFatal(f.title, `${e.message}\n${e.filename}:${e.lineno}`);
});
window.addEventListener('unhandledrejection', (e) => {
  showFatal(fatalText().promise, String(e.reason));
});

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(e: Error): { error: string } {
    return { error: String(e?.stack ?? e) };
  }
  render(): React.ReactNode {
    if (this.state.error) {
      showFatal(fatalText().render, this.state.error);
      return null;
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
