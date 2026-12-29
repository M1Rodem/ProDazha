import {
  useState,
  useEffect,
  useMemo,
  useRef,
  lazy,
  Suspense,
  type ReactNode,
  type ReactElement,
} from 'react';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { appVersion } from '@/shared/lib/version';
import { invoke } from '@tauri-apps/api/core';
import { backupNow, ensureInitialBackup } from '@/shared/lib/backups';
import { requestJournalExport } from '@/shared/lib/journalExport';
import { StateProvider, useApp } from '@/entities/app-state';
import { I18nProvider, useI18n } from '@/shared/i18n';
import { moneyCur } from '@/shared/lib/format';
import { useCountUp } from '@/shared/lib/useCountUp';
import { toast } from '@/shared/lib/toast';
import { runRedo, runUndo, setUndoNotifier } from '@/shared/lib/undo';
import { RECENT_ITEMS_KEY } from '@/shared/lib/storage-keys';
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
import type { NavFocus } from '@/shared/lib/nav';

// страницы грузятся по требованию — быстрее старт и меньше памяти
const DashboardPage = lazy(() => import('@/pages/dashboard/ui/DashboardPage'));
const BuyPage = lazy(() => import('@/pages/buy/ui/BuyPage'));
const StockPage = lazy(() => import('@/pages/stock/ui/StockPage'));
const SellPage = lazy(() => import('@/pages/sell/ui/SellPage'));
const AuctionPage = lazy(() => import('@/pages/auction/ui/AuctionPage'));
const JournalPage = lazy(() => import('@/pages/journal/ui/JournalPage'));
const AdsPage = lazy(() => import('@/pages/ads/ui/AdsPage'));
const SettingsPage = lazy(() => import('@/pages/settings/ui/SettingsPage'));

interface Tab {
  id: string;
  title: string;
  sub: string;
  icon: IconName;
  node: (go: (tab: string, focus?: NavFocus) => void) => ReactNode;
}

function Shell(): ReactElement {
  const { t, lang, setLang } = useI18n();
  const { state, dispatch } = useApp();
  const { deals, settings } = state;
  const cur = settings.currency;
  const goal = settings.targetDaily;
  const [active, setActive] = useState('dash');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [supportFocus, setSupportFocus] = useState(false);

  // актуальное состояние для таймеров/обработчиков без переподписки
  const stateRef = useRef(state);
  stateRef.current = state;
  const tRef = useRef(t);
  tRef.current = t;

  // уведомления об отмене/повторе: в тосте есть кнопка обратного действия
  useEffect(() => {
    setUndoNotifier((kind, label) => {
      const tt = tRef.current;
      if (kind === 'undo') {
        toast(tt.toasts.undoDone(label), 6000, {
          label: tt.toasts.redoAction,
          run: () => {
            if (!runRedo()) toast(tt.toasts.redoNone);
          },
        });
      } else {
        toast(tt.toasts.redoDone(label), 5000, {
          label: tt.toasts.undoAction,
          run: () => {
            if (!runUndo()) toast(tt.toasts.undoNone);
          },
        });
      }
    });
    return () => setUndoNotifier(null);
  }, []);

  // первый запуск после установки/обновления: если бэкапов ещё нет — создать
  // сразу, не дожидаясь первого автобэкапа через 10 минут (защита при миграции)
  useEffect(() => {
    void ensureInitialBackup(stateRef.current);
    // только один раз при монтировании — состояние на этот момент уже загружено
  }, []);

  // автобэкап: раз в 10 минут, независимо от правок (интервал ставится один раз)
  useEffect(() => {
    if (!settings.autoBackup) return;
    const id = window.setInterval(() => void backupNow(stateRef.current), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [settings.autoBackup]);
  // цель на день — блок справа в шапке (только на Дашборде)
  const [editGoal, setEditGoal] = useState(false);
  const goalModal = useModalLifecycle(editGoal);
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
    // недавние предметы для палитры команд (Ctrl+K)
    const recentId = f?.stockItem ?? f?.sellItem;
    if (recentId) {
      try {
        const raw = localStorage.getItem(RECENT_ITEMS_KEY);
        const prev: unknown = raw ? JSON.parse(raw) : [];
        const list = Array.isArray(prev) ? prev.filter((x): x is string => typeof x === 'string') : [];
        const next = [recentId, ...list.filter((x) => x !== recentId)].slice(0, 5);
        localStorage.setItem(RECENT_ITEMS_KEY, JSON.stringify(next));
      } catch {
        // хранилище недоступно — недавние просто не запоминаются
      }
    }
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
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    const un = getCurrentWindow().onCloseRequested((e) => {
      if (settings.trayOnClose !== false) {
        e.preventDefault();
        if (dirtyRef.current > 0) toast(tRef.current.app.trayPending, 6000);
        void (async () => {
          await backupNow(stateRef.current);
          await getCurrentWindow().hide();
          await invoke('tray_suspend');
        })();
      } else {
        void backupNow(stateRef.current);
      }
    });
    return () => {
      void un.then((f) => f());
    };
  }, [settings.trayOnClose]);

  // «луч за мышкой» на карточках: координаты курсора — в CSS-переменные (--mx/--my), без ре-рендеров.
  // rAF-троттлинг + кэш getBoundingClientRect на элемент (сброс при скролле/ресайзе)
  useEffect(() => {
    let raf = 0;
    let lastEvent: PointerEvent | null = null;
    let cache = new WeakMap<Element, { r: DOMRect; ts: number }>();
    const clear = (): void => {
      cache = new WeakMap();
    };
    const apply = (): void => {
      raf = 0;
      const e = lastEvent;
      lastEvent = null;
      if (!e) return;
      const el = (e.target as HTMLElement | null)?.closest?.(
        '.card, .stat, .topbar-goal, .ii-avg, .ii-stats, .ray, .ad-card, .day-card, .bk-row, .support-card',
      ) as HTMLElement | null;
      if (!el) return;
      const hit = cache.get(el);
      let r: DOMRect;
      if (hit && Date.now() - hit.ts < 1000) r = hit.r;
      else {
        r = el.getBoundingClientRect();
        cache.set(el, { r, ts: Date.now() });
      }
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    const onMove = (e: PointerEvent): void => {
      lastEvent = e;
      if (!raf) raf = window.requestAnimationFrame(apply);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      document.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
    };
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
      icon: 'sell',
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
    {
      id: 'settings',
      title: t.nav.settings,
      sub: t.nav.settingsSub,
      icon: 'gear',
      node: () => (
        <SettingsPage
          focusSupport={supportFocus}
          focusAddItem={focus.addItem}
          onFocused={() => {
            setSupportFocus(false);
            setFocus((f) => ({ ...f, addItem: undefined }));
          }}
        />
      ),
    },
  ];

  const tab = TABS.find((x) => x.id === active) ?? TABS[0];

  // актуальные значения для глобальных хоткеев (подписка на keydown — один раз)
  const tabsRef = useRef(TABS);
  tabsRef.current = TABS;
  const paletteRef = useRef(paletteOpen);
  paletteRef.current = paletteOpen;
  const openCalcRef = useRef<() => void>(() => {});
  openCalcRef.current = () => void openCalculator();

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
        openCalcRef.current();
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        window.dispatchEvent(new Event('app-submit'));
        return;
      }
      if (mod && !e.shiftKey && (e.code === 'KeyZ' || e.key.toLowerCase() === 'z') && !typing) {
        e.preventDefault();
        if (!runUndo()) toast(tRef.current.toasts.undoNone);
        return;
      }
      if (
        mod &&
        e.shiftKey &&
        (e.code === 'KeyZ' || e.key.toLowerCase() === 'z' || e.code === 'KeyY' || e.key.toLowerCase() === 'y') &&
        !typing
      ) {
        e.preventDefault();
        if (!runRedo()) toast(tRef.current.toasts.redoNone);
        return;
      }
      if (e.altKey && /^[1-8]$/.test(e.key)) {
        e.preventDefault();
        const target = tabsRef.current[Number(e.key) - 1];
        if (target) {
          setActive(target.id);
          setFocus({});
        }
        return;
      }
      if (e.key === 'Escape' && paletteRef.current) setPaletteOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
        <div className="sidebar-inner">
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
                {settings.showBadges && x.id === 'buy' && buyBadge.n > 0 && (
                  <i
                    key={buyBadge.closing ? 'closing' : buyBadge.n}
                    className={`nav-badge ${buyBadge.closing ? 'closing' : ''}`}
                  >
                    {buyBadge.n}
                  </i>
                )}
                {settings.showBadges && x.id === 'sell' && sellBadge.n > 0 && (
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
          <div className="sidebar-tail">
            {!settings.hideSupportSidebar && (
              <Tooltip title={t.app.supportDev} text={t.app.supportDevTip}>
                <button
                  className="sidebar-support"
                  onClick={() => {
                    setActive('settings');
                    setSupportFocus(true);
                  }}
                  title={t.app.supportDev}
                >
                  <Icon name="heart" size={15} />
                  <span>{t.app.supportDev}</span>
                </button>
              </Tooltip>
            )}
            <button
              className="sidebar-tut"
              title={t.palette.hint}
              aria-label={`${t.app.paletteHint} — ${t.palette.hint}`}
              onClick={() => setPaletteOpen(true)}
            >
              <Icon name="search" size={14} />
              <span>{t.app.paletteHint}</span>
            </button>
            <button
              className="sidebar-tut"
              title={t.onboarding.reopen}
              aria-label={t.onboarding.reopen}
              onClick={() => window.dispatchEvent(new Event('open-onboarding'))}
            >
              <Icon name="book" size={14} />
              <span>{t.onboarding.reopen}</span>
            </button>
            <div className="sidebar-foot mono">
              v{ver || '-'} <LangSwitch />
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div>
            <h1>{tab.title}</h1>
            <div className="topbar-sub">{tab.sub}</div>
          </div>
          <div className="topbar-right">
            {active === 'dash' && (
              <Tooltip title={t.dashboard.goalTitleDay} text={t.dashboard.tipGoal}>
                <div className={`topbar-goal ${goalDone ? 'done' : ''}`}>
                  <div className="topbar-goal-top">
                    <span className="topbar-goal-label">{t.dashboard.goalTitleDay}</span>
                    <button
                      className="icon-btn topbar-goal-edit"
                      title={t.dashboard.editGoal}
                      aria-label={t.dashboard.editGoal}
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
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, goalPct / 100))})` }}
                      />
                    )}
                  </div>
                </div>
              </Tooltip>
            )}
            <Tooltip title={t.common.calculator} text={t.app.tipCalculator}>
              <button
                className="icon-btn topbar-calc"
                title={t.common.calculator}
                aria-label={t.common.calculator}
                onClick={() => void openCalculator()}
              >
                <Icon name="calc" size={22} />
              </button>
            </Tooltip>
          </div>
        </header>
        <div className="content" key={tab.id}>
          <Suspense fallback={<div className="loading">{t.common.loading}</div>}>
            {tab.node(go)}
          </Suspense>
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
          if (!runUndo()) toast(t.toasts.undoNone);
        }}
        onSupport={() => {
          setActive('settings');
          setSupportFocus(true);
        }}
        onAddItem={() => {
          setActive('settings');
          setFocus({ addItem: true });
        }}
        onExportJournal={() => {
          setActive('journal');
          setFocus({});
          requestJournalExport();
        }}
        onOpenTutorial={() => window.dispatchEvent(new Event('open-onboarding'))}
        onSwitchLang={() => setLang(lang === 'ru' ? 'en' : 'ru')}
        onCollapseTray={() => {
          void (async () => {
            await backupNow(stateRef.current);
            await getCurrentWindow().hide();
            await invoke('tray_suspend');
          })();
        }}
      />
      <OnboardingModal
        open={onboarding}
        onClose={() => {
          markOnboardingSeen();
          setOnboarding(false);
        }}
        onGo={(tab, focus) => {
          setOnboarding(false);
          go(tab, focus);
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
