import { useState, useEffect, useMemo, type ReactNode, type ReactElement } from 'react';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { appVersion } from '@/shared/lib/version';
import { invoke } from '@tauri-apps/api/core';
import { backupNow, ensureInitialBackup } from '@/shared/lib/backups';
import { StateProvider, useApp } from '@/entities/app-state';
import { I18nProvider, useI18n } from '@/shared/i18n';
import { moneyCur } from '@/shared/lib/format';
import { useCountUp } from '@/shared/lib/useCountUp';
import { toast } from '@/shared/lib/toast';
import { runUndo } from '@/shared/lib/undo';
import { useModalLifecycle } from '@/shared/lib/useModalLifecycle';
import { Icon, type IconName } from '@/shared/ui/Icon';
import CommandPalette from '@/shared/ui/CommandPalette';
import Tooltip from '@/shared/ui/Tooltip';
import { LogoTrefoil } from '@/shared/ui/LogoTrefoil';
import Toasts from '@/shared/ui/Toasts';
import PromptModal from '@/shared/ui/PromptModal';
import LangSwitch from '@/shared/ui/LangSwitch';
import OnboardingModal from '@/features/onboarding/ui/OnboardingModal';
import { hasSeenOnboarding, markOnboardingSeen } from '@/features/onboarding/lib/flag';
import DashboardPage from '@/pages/dashboard/ui/DashboardPage';
import BuyPage from '@/pages/buy/ui/BuyPage';
import StockPage from '@/pages/stock/ui/StockPage';
import SellPage from '@/pages/sell/ui/SellPage';
import AuctionPage from '@/pages/auction/ui/AuctionPage';
import JournalPage from '@/pages/journal/ui/JournalPage';
import AdsPage from '@/pages/ads/ui/AdsPage';
import SettingsPage from '@/pages/settings/ui/SettingsPage';
import type { NavFocus } from '@/shared/lib/nav';

interface Tab {
  id: string;
  title: string;
  sub: string;
  icon: IconName;
  node: (go: (tab: string, focus?: NavFocus) => void) => ReactNode;
}

function Shell(): ReactElement {
  const { t } = useI18n();
  const { state, dispatch } = useApp();
  const { deals, settings } = state;
  const cur = settings.currency;
  const goal = settings.targetDaily;
  const [active, setActive] = useState('dash');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [supportFocus, setSupportFocus] = useState(false);

  // первый запуск после установки/обновления: если бэкапов ещё нет — создать
  // сразу, не дожидаясь первого автобэкапа через 10 минут (защита при миграции)
  useEffect(() => {
    void ensureInitialBackup(state);
    // только один раз при монтировании — состояние на этот момент уже загружено
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // автобэкап: раз в 10 минут простоя (таймер сбрасывается при каждом изменении данных)
  useEffect(() => {
    const id = window.setInterval(() => void backupNow(state), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [state]);
  // цель на день — блок справа в шапке (только на Дашборде)
  const [editGoal, setEditGoal] = useState(false);
  const goalModal = useModalLifecycle(editGoal, () => setEditGoal(false));
  const [goalInput, setGoalInput] = useState(0);
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const dayKey = dayStart.toDateString();
  const todayProfit = useMemo(
    () =>
      deals.filter((d) => d.kind === 'sell' && d.ts >= dayStart.getTime()).reduce((s, d) => s + d.profit, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deals, dayKey],
  );
  const todayCount = useCountUp(todayProfit);
  const goalPct = goal > 0 ? Math.max(0, Math.min(100, Math.round((todayProfit / goal) * 100))) : 0;
  const goalDone = goal > 0 && todayProfit >= goal;

  function saveGoal(): void {
    dispatch({
      type: 'updateSettings',
      patch: { targetDaily: Math.max(0, Math.floor(goalInput)) },
    });
    setEditGoal(false);
  }
  // версия приложения — из getVersion() через shared/lib/version (без хардкода)
  const [ver, setVer] = useState('');
  useEffect(() => {
    appVersion()
      .then(setVer)
      .catch(() => setVer(''));
  }, []);
  // фокус перехода: подсветить предмет на Складе / операцию в Журнале / позицию на Продаже
  const [focus, setFocus] = useState<NavFocus>({});
  const go = (tab: string, f?: NavFocus): void => {
    setActive(tab);
    setFocus(f ?? {});
  };
  // незаписанные позиции в Скупке (бейдж на вкладке) — считаем прямо из черновика
  const pendingBuy = useMemo(() => {
    let n = 0;
    for (const [id, row] of Object.entries(state.draft.buyRows)) {
      if (row.qty > 0 && state.items.some((i) => i.id === id)) n += 1;
    }
    return n;
  }, [state.draft.buyRows, state.items]);
  const [buyBadge, setBuyBadge] = useState({ n: 0, closing: false });
  useEffect(() => {
    setBuyBadge((b) => {
      if (pendingBuy === 0 && b.n > 0) {
        window.setTimeout(() => setBuyBadge({ n: 0, closing: false }), 300);
        return { n: b.n, closing: true };
      }
      return { n: pendingBuy, closing: false };
    });
  }, [pendingBuy]);
  const pendingSell = state.draft.sell && state.draft.sell.qty > 0 ? 1 : 0;
  const [sellBadge, setSellBadge] = useState({ n: 0, closing: false });
  useEffect(() => {
    setSellBadge((b) => {
      if (pendingSell === 0 && b.n > 0) {
        window.setTimeout(() => setSellBadge({ n: 0, closing: false }), 300);
        return { n: b.n, closing: true };
      }
      return { n: pendingSell, closing: false };
    });
  }, [pendingSell]);
  const dirty = pendingBuy + pendingSell;

  // X сворачивает в трей (как Discord), если включено в настройках; полный выход — меню трея
  // (предупреждаем, если в Скупке/Продаже остались незаписанные строки)
  // перед скрытием: автобэкап (после suspend JS-таймеры рендера замрут) + suspend движка
  useEffect(() => {
    const un = getCurrentWindow().onCloseRequested((e) => {
      if (settings.trayOnClose !== false) {
        e.preventDefault();
        if (dirty > 0) toast(t.app.trayPending, 6000);
        void (async () => {
          await backupNow(state);
          await getCurrentWindow().hide();
          await invoke('tray_suspend');
        })();
      } else {
        void backupNow(state);
      }
    });
    return () => {
      void un.then((f) => f());
    };
  }, [settings.trayOnClose, dirty, t, state]);

  // «луч за мышкой» на карточках: координаты курсора — в CSS-переменные (--mx/--my), без ре-рендеров
  useEffect(() => {
    const onMove = (e: PointerEvent): void => {
      const el = (e.target as HTMLElement | null)?.closest?.(
        '.card, .stat, .topbar-goal, .ii-avg, .ii-stats',
      ) as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', onMove);
    return () => document.removeEventListener('pointermove', onMove);
  }, []);

  // калькулятор — отдельное окно (второй вызов = фокус существующего)
  async function openCalculator(): Promise<void> {
    const existing = await WebviewWindow.getByLabel('calculator');
    if (existing) {
      await existing.setFocus();
      return;
    }
    try {
      new WebviewWindow('calculator', {
        url: 'calculator.html',
        title: t.calculator.title,
        width: 420,
        height: 560,
        minWidth: 340,
        minHeight: 500,
        resizable: true,
        center: true,
      });
    } catch {
      toast(t.toasts.calcOpenFail);
    }
  }
  const [onboarding, setOnboarding] = useState(() => {
    // только при самом первом запуске: нет сохранённых данных и обучение не показывали.
    // Сброс данных флаг не снимает — повторное обучение только через кнопку в сайдбаре.
    try {
      return localStorage.getItem('prodaza-state-v1') === null && !hasSeenOnboarding();
    } catch {
      return false;
    }
  });

  // кнопка «Обучение» в настройках открывает модал через событие
  useEffect(() => {
    const onOpen = (): void => setOnboarding(true);
    window.addEventListener('open-onboarding', onOpen);
    return () => window.removeEventListener('open-onboarding', onOpen);
  }, []);

  const TABS: Tab[] = [
    { id: 'dash', title: t.nav.dashboard, sub: t.nav.dashboardSub, icon: 'dash', node: (go) => <DashboardPage go={go} /> },
    {
      id: 'buy',
      title: t.nav.buy,
      sub: t.nav.buySub,
      icon: 'cart',
      node: (go) => (
        <BuyPage
          go={go}
          focusItem={focus.buyItem}
          onFocused={() => setFocus((f) => ({ ...f, buyItem: undefined }))}
        />
      ),
    },
    {
      id: 'stock',
      title: t.nav.stock,
      sub: t.nav.stockSub,
      icon: 'warehouse',
      node: (go) => (
        <StockPage
          go={go}
          focusItem={focus.stockItem}
          onFocused={() => setFocus((f) => ({ ...f, stockItem: undefined }))}
        />
      ),
    },
    {
      id: 'sell',
      title: t.nav.sell,
      sub: t.nav.sellSub,
      icon: 'money',
      node: () => (
        <SellPage
          go={go}
          focusItem={focus.sellItem}
          onFocused={() => setFocus((f) => ({ ...f, sellItem: undefined }))}
        />
      ),
    },
    { id: 'auction', title: t.nav.auction, sub: t.nav.auctionSub, icon: 'globe', node: (go) => <AuctionPage go={go} /> },
    {
      id: 'journal',
      title: t.nav.journal,
      sub: t.nav.journalSub,
      icon: 'book',
      node: () => (
        <JournalPage
          focusDeal={focus.deal}
          onFocused={() => setFocus((f) => ({ ...f, deal: undefined }))}
        />
      ),
    },
    { id: 'ads', title: t.nav.ads, sub: t.nav.adsSub, icon: 'ads', node: () => <AdsPage /> },
    { id: 'settings', title: t.nav.settings, sub: t.nav.settingsSub, icon: 'gear', node: () => <SettingsPage focusSupport={supportFocus} onFocused={() => setSupportFocus(false)} /> },
  ];

  const tab = TABS.find((x) => x.id === active) ?? TABS[0];

  // глобальные горячие клавиши: палитра, вкладки, запись формы, отмена, калькулятор
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null;
      const typing =
        !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.shiftKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (mod && e.shiftKey && (e.code === 'KeyC' || e.key.toLowerCase() === 'c')) {
        e.preventDefault();
        void openCalculator();
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        window.dispatchEvent(new Event('app-submit'));
        return;
      }
      if (mod && !e.shiftKey && (e.code === 'KeyZ' || e.key.toLowerCase() === 'z') && !typing) {
        e.preventDefault();
        const label = runUndo();
        toast(label ? t.toasts.undoDone(label) : t.toasts.undoNone);
        return;
      }
      if (e.altKey && /^[1-7]$/.test(e.key)) {
        e.preventDefault();
        const target = TABS[Number(e.key) - 1];
        if (target) {
          setActive(target.id);
          setFocus({});
        }
        return;
      }
      if (e.key === 'Escape' && paletteOpen) setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // колесо мыши не должно менять число в number-инпутах
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const el = e.target as HTMLElement;
      if (el instanceof HTMLInputElement && el.type === 'number') el.blur();
    };
    document.addEventListener('wheel', onWheel, { passive: true });
    return () => document.removeEventListener('wheel', onWheel);
  }, []);

  // проверка версии один раз при запуске: вышла новая — тост-подсказка в настройки
  useEffect(() => {
    void (async () => {
      try {
        const v = await appVersion();
        const res = await invoke<{
          latest: string;
          update_available: boolean;
          download_url: string | null;
        }>('updater_check', { currentVersion: v, token: '' });
        if (res.update_available && res.download_url) {
          toast(t.updater.launchToast(res.latest), 7000);
        }
      } catch {
        // оффлайн/сбой при старте — молча, без спама
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-mark">
            <LogoTrefoil size={26} />
          </div>
          <div className="logo-text">
            <div className="logo-title">{t.app.title}</div>
            <div className="logo-sub">{t.app.subtitle}</div>
          </div>
        </div>
        <nav className="nav">
          {TABS.map((x) => (
            <button
              key={x.id}
              className={`nav-item ${active === x.id ? 'active' : ''}`}
              onClick={() => setActive(x.id)}
              title={x.title}
            >
              <Icon name={x.icon} size={17} />
              <span className="nav-label">{x.title}</span>
              {x.id === 'buy' && buyBadge.n > 0 && (
                <i
                  key={buyBadge.closing ? 'closing' : buyBadge.n}
                  className={`nav-badge ${buyBadge.closing ? 'closing' : ''}`}
                >
                  {buyBadge.n}
                </i>
              )}
              {x.id === 'sell' && sellBadge.n > 0 && (
                <i
                  key={sellBadge.closing ? 'closing' : sellBadge.n}
                  className={`nav-badge ${sellBadge.closing ? 'closing' : ''}`}
                >
                  {sellBadge.n}
                </i>
              )}
              {active === x.id && <i className="nav-dot" />}
            </button>
          ))}
        </nav>
        <Tooltip title={t.app.supportDev} text={t.app.supportDevTip}>
          <button
            className="sidebar-support"
            onClick={() => {
              setActive('settings');
              setSupportFocus(true);
            }}
          >
            <Icon name="heart" size={15} />
            <span>{t.app.supportDev}</span>
          </button>
        </Tooltip>
        <button
          className="sidebar-tut"
          title={t.palette.hint}
          onClick={() => setPaletteOpen(true)}
        >
          <Icon name="search" size={14} />
          <span>{t.app.paletteHint}</span>
        </button>
        <button
          className="sidebar-tut"
          title={t.onboarding.reopen}
          onClick={() => window.dispatchEvent(new Event('open-onboarding'))}
        >
          <Icon name="book" size={14} />
          <span>{t.onboarding.reopen}</span>
        </button>
        <div className="sidebar-foot mono">
          v{ver || '-'} <Tooltip title={t.common.language} text={t.app.tipLang}><span><LangSwitch /></span></Tooltip>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <h1>{tab.title}</h1>
            <div className="topbar-sub">{tab.sub}</div>
          </div>
          <div className="topbar-right">
            <Tooltip title={t.dashboard.goalTitleDay} text={t.dashboard.tipGoal}>
              <div className={`topbar-goal ${goalDone ? 'done' : ''}`}>
                <div className="topbar-goal-top">
                  <span className="topbar-goal-label">{t.dashboard.goalTitleDay}</span>
                  <button
                    className="icon-btn topbar-goal-edit"
                    title={t.dashboard.editGoal}
                    onClick={() => {
                      setGoalInput(goal > 0 ? goal : 0);
                      setEditGoal(true);
                    }}
                  >
                    <Icon name="edit" size={12} />
                  </button>
                </div>
                <div className="topbar-goal-nums">
                  <b className="topbar-goal-num">{moneyCur(todayCount, cur)}</b>
                  {goal > 0 && <span className="topbar-goal-max">/ {moneyCur(goal, cur)}</span>}
                  {goal > 0 && (
                    <span className={`topbar-goal-pct ${goalDone ? 'ok' : ''}`}>{goalPct}%</span>
                  )}
                </div>
                <div className="topbar-goal-bar">
                  {goal > 0 && (
                    <div
                      className={`goal-fill ${goalDone ? 'done' : ''}`}
                      style={{ width: `${goalPct}%` }}
                    />
                  )}
                </div>
              </div>
            </Tooltip>
            <Tooltip title={t.common.calculator} text={t.app.tipCalculator}>
              <button
                className="icon-btn topbar-calc"
                title={t.common.calculator}
                onClick={() => void openCalculator()}
              >
                <Icon name="calc" size={22} />
              </button>
            </Tooltip>
          </div>
        </header>
        <div className="content" key={tab.id}>
          {tab.node(go)}
        </div>
      </main>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        tabs={TABS.map((x) => ({ id: x.id, title: x.title, sub: x.sub, icon: x.icon }))}
        items={state.items.filter((i) => i.active).map((i) => ({ id: i.id, name: i.name }))}
        onGoTab={(id) => {
          setActive(id);
          setFocus({});
        }}
        onGoStockItem={(id) => go('stock', { stockItem: id })}
        onGoSellItem={(id) => go('sell', { sellItem: id })}
        onOpenCalculator={() => void openCalculator()}
        onUndo={() => {
          const label = runUndo();
          toast(label ? t.toasts.undoDone(label) : t.toasts.undoNone);
        }}
        onSupport={() => {
          setActive('settings');
          setSupportFocus(true);
        }}
      />
      <OnboardingModal
        open={onboarding}
        onClose={() => {
          markOnboardingSeen();
          setOnboarding(false);
        }}
        onGo={(id) => {
          setOnboarding(false);
          go(id);
        }}
      />
      {goalModal.visible && (
        <PromptModal
          closing={goalModal.closing}
          title={t.dashboard.editGoal}
          label={t.settings.targetDaily}
          value={goalInput}
          onChange={setGoalInput}
          onOk={saveGoal}
          onCancel={() => setEditGoal(false)}
          okLabel={t.common.save}
          cancelLabel={t.common.cancel}
        />
      )}
      <Toasts />
    </div>
  );
}

export default function App(): ReactElement {
  return (
    <StateProvider>
      <I18nProvider>
        <Shell />
      </I18nProvider>
    </StateProvider>
  );
}
