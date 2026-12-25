import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type Dispatch,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { Catalog } from '@/entities/item/model/types';
import { uid } from '@/shared/lib/format';
import { OLD_STATE_KEY, STATE_KEY } from '@/shared/lib/storage-keys';
import { makeItem } from '@/entities/item/model/makeItem';
import type { Item } from '@/entities/item/model/types';
import { DEFAULT_SETTINGS, type AppState, type Action } from './state';
import { migrateOld, normalizeState } from './normalize';

function defaultItems(): Item[] {
  return [
    makeItem({ name: 'Огромный подарок' }),
    makeItem({ name: 'Большой подарок' }),
    makeItem({ name: 'Обычный подарок' }),
    makeItem({ name: 'Маленький подарок' }),
    makeItem({ name: 'Скромный подарок' }),
  ];
}

function freshState(empty = false): AppState {
  return {
    items: empty ? [] : defaultItems(),
    deals: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

function loadState(): AppState {
  for (const key of [STATE_KEY, OLD_STATE_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      if (key === OLD_STATE_KEY) {
        const migrated = migrateOld(raw);
        if (migrated) return migrated;
        continue;
      }
      const normalized = normalizeState(JSON.parse(raw) as Partial<AppState>);
      if (normalized) return normalized;
    } catch {
      // повреждённое состояние — начнём заново
    }
  }
  return freshState();
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'updateItem':
      return {
        ...state,
        items: state.items.map((g) => (g.id === action.id ? { ...g, ...action.patch } : g)),
      };
    case 'addItem':
      return {
        ...state,
        items: [...state.items, makeItem({ name: 'Новая позиция' }, 100)],
      };
    case 'addItemWith':
      return { ...state, items: [...state.items, action.item] };
    case 'purchase': {
      const item = state.items.find((i) => i.id === action.itemId);
      if (!item || action.qty <= 0 || action.price < 0) return state;
      const paid = action.price * action.qty;
      const deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'buy' as const,
        channel: 'direct' as const,
        itemId: item.id,
        itemName: item.name,
        qty: action.qty,
        price: action.price,
        paid,
        got: 0,
        profit: 0,
      };
      return {
        ...state,
        items: state.items.map((i) =>
          i.id === item.id ? { ...i, stock: i.stock + action.qty } : i,
        ),
        deals: [deal, ...state.deals],
      };
    }
    case 'sell': {
      const item = state.items.find((i) => i.id === action.itemId);
      if (!item || action.qty <= 0 || action.received < 0) return state;
      const qty = Math.min(action.qty, item.stock);
      if (qty <= 0) return state;
      // себестоимость — от прайса закупки (предсказуемо, без «смешанных» средних)
      // аукцион: комиссия из настроек; прямая: без комиссии
      // received — ЧИСТЫМИ (на руки); price сохраняется как цена покупателя за шт (до комиссии)
      const comm = action.channel === 'auction' ? state.settings.commission : 0;
      const got = action.received;
      const gross = comm < 1 ? got / (1 - comm) : got;
      const paid = item.buy * qty;
      const deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'sell' as const,
        channel: action.channel,
        itemId: item.id,
        itemName: item.name,
        qty,
        price: qty > 0 ? gross / qty : 0,
        paid,
        got,
        profit: got - paid,
      };
      return {
        ...state,
        items: state.items.map((i) =>
          i.id === item.id ? { ...i, stock: i.stock - qty } : i,
        ),
        deals: [deal, ...state.deals],
      };
    }
    case 'removeItem':
      return { ...state, items: state.items.filter((g) => g.id !== action.id) };
    case 'addDeal':
      return { ...state, deals: [action.deal, ...state.deals] };
    case 'removeDeal':
      return { ...state, deals: state.deals.filter((d) => d.id !== action.id) };
    case 'clearDeals':
      return { ...state, deals: [] };
    case 'updateSettings':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'applyCapital':
      // ручная установка капитала: журнал сбрасывается — введённая сумма
      // становится стартовой точкой; склад не трогаем
      return {
        ...state,
        settings: { ...state.settings, startCapital: Math.max(0, action.value) },
        deals: [],
      };
    case 'addOther': {
      // поправка капитала «за другое»: +дельта как приход, −дельта как расход.
      // История сделок остаётся; в графиках появляется точка «За другое»
      if (!action.delta) return state;
      const deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'other' as const,
        channel: 'direct' as const,
        itemName: '',
        qty: 0,
        price: 0,
        paid: action.delta < 0 ? -action.delta : 0,
        got: action.delta > 0 ? action.delta : 0,
        profit: 0,
      };
      return { ...state, deals: [deal, ...state.deals] };
    }
    case 'import':
      return action.state;
    case 'reset':
      return freshState(true);
    case 'moveItem': {
      const arr = [...state.items];
      const [moved] = arr.splice(action.from, 1);
      if (!moved) return state;
      arr.splice(action.to, 0, moved);
      return { ...state, items: arr };
    }
    default:
      return state;
  }
}

interface Ctx {
  state: AppState;
  dispatch: Dispatch<Action>;
  catalog: Catalog | null;
  setCatalog: (c: Catalog) => void;
}

const StateCtx = createContext<Ctx | null>(null);

let catalogRef: Catalog | null = null;

export function StateProvider({ children }: { children: ReactNode }): ReactElement {
  const [state, dispatch] = useReducer(reducer, null, loadState);
  const [catalog, setCatalogState] = useState<Catalog | null>(catalogRef);
  const saveTimer = useRef<number | null>(null);

  // запись состояния с debounce 300мс: переименование не должно писать весь JSON на каждый символ
  useEffect(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(STATE_KEY, JSON.stringify(state));
      } catch {
        // хранилище недоступно — работаем в памяти
      }
    }, 300);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [state]);

  // мгновенная запись при закрытии окна — последние правки не теряются
  useEffect(() => {
    const flush = (): void => {
      try {
        localStorage.setItem(STATE_KEY, JSON.stringify(state));
      } catch {
        // хранилище недоступно — работаем в памяти
      }
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, [state]);

  useEffect(() => {
    const apply = (): void => {
      document.documentElement.dataset.theme = state.settings.theme;
      document.documentElement.dataset.accent = state.settings.accent;
    };
    // плавный кроссфейд всех цветов при смене темы/акцента (View Transitions, Chromium).
    // старт нового перехода во время старого — норма: его отмену (AbortError) глушим,
    // иначе она всплывает unhandled-рекцией на весь экран
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    if (typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(apply).finished.catch(() => {});
    } else apply();
  }, [state.settings.theme, state.settings.accent]);

  const setCatalog = (c: Catalog): void => {
    catalogRef = c;
    setCatalogState(c);
  };

  const value = useMemo<Ctx>(() => ({ state, dispatch, catalog, setCatalog }), [state, catalog]);
  return <StateCtx.Provider value={value}>{children}</StateCtx.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(StateCtx);
  if (!ctx) throw new Error('useApp вне StateProvider');
  return ctx;
}
