import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type Dispatch,
  type ReactNode,
  type ReactElement,
} from 'react';
import type { Settings } from '@/entities/settings/model/types';
import type { Catalog, Item, TrackedItem } from '@/entities/item/model/types';
import type { Deal } from '@/entities/deal/model/types';
import { uid } from '@/shared/lib/format';
import { avgBuyPrice } from '@/shared/lib/calc';

/** Корневое состояние приложения: прайс, журнал, настройки */
export interface AppState {
  items: Item[];
  deals: Deal[];
  settings: Settings;
}


const KEY = 'prodaza-state-v1';
const OLD_KEY = 'prodazhnik-state-v1';

export const DEFAULT_SETTINGS: Settings = {
  commission: 0.05,
  currency: '₽',
  theme: 'dark',
  accent: 'amber',
  startCapital: 0,
  region: 'RU',
  autoRefreshSec: 60,
  adsHeader: 'СКУПАЮ [Вступайте в мой отряд]',
  adsRepeats: 3,
  adsSource: 'buy',
  adsRound: 'thousand',
  adTemplate:
    'СКУПАЮ {name} ПО {buy} — дорого, сразу, много!\nПРОДАЮ {name} ОПТОМ {lot} ШТ ЗА {sell}/ШТ — выгодно, пишите!',
};

function defaultItems(): Item[] {
  const mk = (name: string): Item => ({
    id: uid(),
    name,
    buy: 0,
    sell: 0,
    stock: 0,
    lotSize: 1,
    auctionId: '',
    category: '',
    active: true,
    iconData: null,
  });
  return [
    mk('Огромный подарок'),
    mk('Большой подарок'),
    mk('Обычный подарок'),
    mk('Маленький подарок'),
    mk('Скромный подарок'),
  ];
}

function freshState(empty = false): AppState {
  return {
    items: empty ? [] : defaultItems(),
    deals: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

/** Миграция со старого формата (v0.1: gifts → items) */
function migrateOld(raw: string): AppState | null {
  try {
    const p = JSON.parse(raw) as {
      gifts?: Array<{ id: string; name: string; buy: number; sell: number; stock: number; auctionId?: string }>;
      deals?: Deal[];
      settings?: Partial<Settings>;
    };
    if (!Array.isArray(p.gifts)) return null;
    const items: Item[] = p.gifts.map((g) => ({
      id: g.id || uid(),
      name: g.name,
      buy: g.buy,
      sell: g.sell,
      stock: g.stock,
      lotSize: 100,
      auctionId: g.auctionId ?? '',
      category: '',
      active: true,
      iconData: null,
    }));
    const tracked: TrackedItem[] = p.gifts
      .filter((g) => g.auctionId)
      .map((g) => ({ auctionId: g.auctionId as string, name: g.name, category: '' }));
    mergeTracked(items, tracked);
    return {
      items,
      deals: (Array.isArray(p.deals) ? p.deals : []).map((d) => ({ ...d, kind: d.kind ?? 'sell' })),
      settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
    };
  } catch {
    return null;
  }
}

/** Старые отслеживаемые предметы вливаются в позиции (по auctionId, без дублей) */
function mergeTracked(items: Item[], tracked: TrackedItem[]): void {
  for (const t of tracked) {
    if (!t.auctionId) continue;
    if (items.some((i) => i.auctionId === t.auctionId)) continue;
    items.push({
      id: uid(),
      name: t.name,
      buy: 0,
      sell: 0,
      stock: 0,
      lotSize: 1,
      auctionId: t.auctionId,
      category: t.category ?? '',
      active: true,
      iconData: null,
    });
  }
}

function loadState(): AppState {
  for (const key of [KEY, OLD_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      if (key === OLD_KEY) {
        const migrated = migrateOld(raw);
        if (migrated) return migrated;
        continue;
      }
      const p = JSON.parse(raw) as Partial<AppState> & { tracked?: TrackedItem[] };
      if (Array.isArray(p.items) && Array.isArray(p.deals) && p.settings) {
        const items: Item[] = p.items.map((i) => ({
          ...i,
          auctionId: i.auctionId ?? '',
          category: i.category ?? '',
          lotSize: i.lotSize ?? 100,
          active: i.active ?? true,
          iconData: i.iconData ?? null,
        }));
        mergeTracked(items, Array.isArray(p.tracked) ? p.tracked : []);
        return {
          items,
          deals: p.deals.map((d) => ({ ...d, kind: d.kind ?? 'sell' })),
          settings: { ...DEFAULT_SETTINGS, ...p.settings },
        };
      }
    } catch {
      // повреждённое состояние — начнём заново
    }
  }
  return freshState();
}

export type Action =
  | { type: 'updateItem'; id: string; patch: Partial<Item> }
  | { type: 'addItem' }
  | { type: 'addItemWith'; item: Item }
  | { type: 'removeItem'; id: string }
  | { type: 'purchase'; itemId: string; qty: number; price: number }
  | { type: 'sell'; itemId: string; qty: number; price: number }
  | { type: 'addDeal'; deal: Deal }
  | { type: 'removeDeal'; id: string }
  | { type: 'clearDeals' }
  | { type: 'updateSettings'; patch: Partial<Settings> }
  | { type: 'import'; state: AppState }
  | { type: 'reset' }
  | { type: 'moveItem'; from: number; to: number };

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
        items: [
          ...state.items,
          {
            id: uid(),
            name: 'Новая позиция',
            buy: 0,
            sell: 0,
            stock: 0,
            lotSize: 100,
            auctionId: '',
            category: '',
            active: true,
            iconData: null,
          },
        ],
      };
    case 'addItemWith':
      return { ...state, items: [...state.items, action.item] };
    case 'purchase': {
      const item = state.items.find((i) => i.id === action.itemId);
      if (!item || action.qty <= 0 || action.price < 0) return state;
      const paid = action.price * action.qty;
      const deal: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'buy',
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
      if (!item || action.qty <= 0 || action.price < 0) return state;
      const qty = Math.min(action.qty, item.stock);
      if (qty <= 0) return state;
      const avg = avgBuyPrice(state.deals, item.id) ?? item.buy;
      const gross = action.price * qty;
      const got = gross * (1 - state.settings.commission);
      const paid = avg * qty;
      const deal: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'sell',
        itemId: item.id,
        itemName: item.name,
        qty,
        price: action.price,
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

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // хранилище недоступно — работаем в памяти
    }
  }, [state]);

  useEffect(() => {
    const apply = (): void => {
      document.documentElement.dataset.theme = state.settings.theme;
      document.documentElement.dataset.accent = state.settings.accent;
    };
    // плавный кроссфейд всех цветов при смене темы/акцента (View Transitions, Chromium)
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (typeof doc.startViewTransition === 'function') doc.startViewTransition(apply);
    else apply();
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
