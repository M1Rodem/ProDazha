import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import './app/styles/index.css';

/** Чёрный экран вместо молчаливого падения: любая ошибка — видна на экране */
function showFatal(title: string, detail: string): void {
  const el = document.getElementById('fatal');
  if (!el) return;
  el.style.display = 'block';
  el.innerHTML = `
    <div style="font-size:18px;font-weight:700;margin-bottom:10px">${title}</div>
    <pre style="white-space:pre-wrap;font-size:12px;color:#f87171;user-select:text">${detail}</pre>
    <div style="color:#96a19b;font-size:12px">Сделай скрин этого экрана и отправь разработчику.</div>`;
}

window.addEventListener('error', (e) => {
  showFatal('Ошибка интерфейса', `${e.message}\n${e.filename}:${e.lineno}`);
});
window.addEventListener('unhandledrejection', (e) => {
  showFatal('Ошибка интерфейса (promise)', String(e.reason));
});

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(e: Error): { error: string } {
    return { error: String(e?.stack ?? e) };
  }
  render(): React.ReactNode {
    if (this.state.error) {
      showFatal('Ошибка отрисовки', this.state.error);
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
