import { useState, useEffect, type ReactNode, type ReactElement } from 'react';
import { StateProvider } from './state';
import { Icon, type IconName } from './components/Icon';
import { LogoTrefoil } from './components/LogoTrefoil';
import Dashboard from './components/Dashboard';
import BuyNow from './components/BuyNow';
import Stock from './components/Stock';
import SellTab from './components/SellTab';
import Auction from './components/Auction';
import Journal from './components/Journal';
import Ads from './components/Ads';
import SettingsPage from './components/SettingsPage';

interface Tab {
  id: string;
  title: string;
  sub: string;
  icon: IconName;
  node: (go: (tab: string) => void) => ReactNode;
}

const TABS: Tab[] = [
  { id: 'dash', title: 'Дашборд', sub: 'Важные данные и графики', icon: 'dash', node: () => <Dashboard /> },
  { id: 'buy', title: 'Скупка', sub: 'Цены → итог → копировать продавцу', icon: 'cart', node: () => <BuyNow /> },
  { id: 'stock', title: 'Склад', sub: 'Что закуплено и что ждёт продажи', icon: 'warehouse', node: () => <Stock /> },
  { id: 'sell', title: 'Продажа', sub: 'Лотами на аукционе → профит', icon: 'trend', node: () => <SellTab /> },
  { id: 'auction', title: 'Аукцион', sub: 'Живые цены Stalzone', icon: 'globe', node: (go) => <Auction go={go} /> },
  { id: 'journal', title: 'Журнал', sub: 'История операций', icon: 'book', node: () => <Journal /> },
  { id: 'ads', title: 'Объявления', sub: 'Тексты для чата в один клик', icon: 'ads', node: () => <Ads /> },
  { id: 'settings', title: 'Настройки', sub: 'Аукцион, комиссия, тема, данные', icon: 'gear', node: () => <SettingsPage /> },
];

function Shell(): ReactElement {
  const [active, setActive] = useState('dash');
  const tab = TABS.find((t) => t.id === active) ?? TABS[0];

  // колесо мыши не должно менять число в number-инпутах
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      if (t instanceof HTMLInputElement && t.type === 'number') t.blur();
    };
    document.addEventListener('wheel', onWheel, { passive: true });
    return () => document.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-mark">
            <LogoTrefoil size={26} />
          </div>
          <div className="logo-text">
            <div className="logo-title">PRODAZHA</div>
            <div className="logo-sub">торговый терминал</div>
          </div>
        </div>
        <nav className="nav">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`nav-item ${active === t.id ? 'active' : ''}`}
              onClick={() => setActive(t.id)}
              title={t.title}
            >
              <Icon name={t.icon} size={17} />
              <span className="nav-label">{t.title}</span>
              {active === t.id && <i className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot mono">v1.0.0 · все данные локально</div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <h1>{tab.title}</h1>
            <div className="topbar-sub">{tab.sub}</div>
          </div>
        </header>
        <div className="content" key={tab.id}>
          {tab.node(setActive)}
        </div>
      </main>
    </div>
  );
}

export default function App(): ReactElement {
  return (
    <StateProvider>
      <Shell />
    </StateProvider>
  );
}
