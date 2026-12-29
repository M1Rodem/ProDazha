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
import { BUY_ROWS_KEY, OLD_STATE_KEY, STATE_KEY } from '@/shared/lib/storage-keys';
import { avgBuyPrice } from '@/shared/lib/calc';
import { makeItem } from '@/entities/item/model/makeItem';
import type { Item } from '@/entities/item/model/types';
import type { Deal } from '@/entities/deal/model/types';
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
    draft: { buyRows: {}, sell: null },
  };
}

/** Черновик Скупки раньше жил отдельным ключом — переносим в состояние один раз */
function migrateLegacyBuyRows(state: AppState): AppState {
  if (Object.keys(state.draft.buyRows).length > 0) return state;
  try {
    const raw = localStorage.getItem(BUY_ROWS_KEY);
    if (!raw) return state;
    const parsed = JSON.parse(raw) as Record<string, { price?: unknown; qty?: unknown }>;
    const buyRows: AppState['draft']['buyRows'] = {};
    for (const [id, rec] of Object.entries(parsed ?? {})) {
      const price = Number(rec?.price);
      const qty = Number(rec?.qty);
      if (!Number.isFinite(price) || !Number.isFinite(qty) || price < 0 || qty < 0) continue;
      buyRows[id] = { price, qty: Math.floor(qty) };
    }
    return { ...state, draft: { ...state.draft, buyRows } };
  } catch {
    return state;
  }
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
      if (normalized) return migrateLegacyBuyRows(normalized);
    } catch {
      // повреждённое состояние — начнём заново
    }
  }
  return freshState();
}

/** Изменение остатка, которое применила сделка (для старых записей — оценка по типу) */
function dealStockDelta(deal: Deal): number {
  if (typeof deal.stockDelta === 'number') return deal.stockDelta;
  if (deal.kind === 'buy') return deal.qty;
  if (deal.kind === 'sell') return -deal.qty;
  if (deal.kind === 'inventory') return deal.qty;
  return 0;
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'updateItem':
      return {
        ...state,
        items: state.items.map((g) => {
          if (g.id !== action.id) return g;
          const patch = { ...action.patch };
          // остаток на складе не может быть отрицательным
          if (patch.stock !== undefined) patch.stock = Math.max(0, Math.floor(patch.stock));
          return { ...g, ...patch };
        }),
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
      const qty = Math.floor(action.qty);
      const paid = action.price * qty;
      const deal: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'buy',
        channel: 'direct',
        itemId: item.id,
        itemName: item.name,
        qty,
        price: action.price,
        paid,
        got: 0,
        profit: 0,
        stockDelta: qty,
      };
      return {
        ...state,
        items: state.items.map((i) => (i.id === item.id ? { ...i, stock: i.stock + qty } : i)),
        deals: [deal, ...state.deals],
      };
    }
    case 'sell': {
      const item = state.items.find((i) => i.id === action.itemId);
      if (!item || action.qty <= 0 || action.received < 0) return state;
      const qty = Math.floor(action.qty);
      if (qty <= 0) return state;
      // себестоимость — по текущему остатку (скользящая средняя), транзит — только со склада
      const costUnit = avgBuyPrice(state.deals, item.id) ?? item.buy;
      const costQty = Math.min(qty, Math.max(0, item.stock));
      // комиссия сделки: явно переданная ставка, иначе из настроек (только аукцион)
      const comm =
        action.commission ?? (action.channel === 'auction' ? state.settings.commission : 0);
      const got = action.received;
      const gross = comm < 1 ? got / (1 - comm) : got;
      const paid = costUnit * costQty;
      const deal: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'sell',
        channel: action.channel,
        itemId: item.id,
        itemName: item.name,
        qty,
        price: qty > 0 ? gross / qty : 0,
        paid,
        got,
        profit: got - paid,
        commission: comm,
        costUnit,
        stockDelta: costQty === 0 ? 0 : -costQty,
      };
      return {
        ...state,
        // транзитная продажа: остаток не уходит в минус, просто становится нулём
        items: state.items.map((i) =>
          i.id === item.id ? { ...i, stock: Math.max(0, i.stock - costQty) } : i,
        ),
        deals: [deal, ...state.deals],
      };
    }
    case 'removeItem':
      return { ...state, items: state.items.filter((g) => g.id !== action.id) };
    case 'addDeal':
      return { ...state, deals: [action.deal, ...state.deals] };
    case 'removeDeal': {
      const deal = state.deals.find((d) => d.id === action.id);
      if (!deal) return state;
      // удаление операции откатывает и её влияние на склад
      const delta = dealStockDelta(deal);
      const item = deal.itemId ? state.items.find((i) => i.id === deal.itemId) : undefined;
      const items = item
        ? state.items.map((i) =>
            i.id === item.id ? { ...i, stock: Math.max(0, i.stock - delta) } : i,
          )
        : state.items;
      return { ...state, items, deals: state.deals.filter((d) => d.id !== action.id) };
    }
    case 'updateDeal': {
      const src = state.deals.find((d) => d.id === action.id);
      if (!src) return state;
      const next: Deal = { ...src, ...action.patch };
      next.qty =
        next.kind === 'inventory'
          ? Math.trunc(next.qty)
          : Math.max(1, Math.floor(next.qty));
      next.price = Math.max(0, next.price);
      next.got = Math.max(0, next.got);

      const item = src.itemId ? state.items.find((i) => i.id === src.itemId) : undefined;
      const oldDelta = dealStockDelta(src);
      const cur = item ? Math.max(0, item.stock) : 0;
      // остаток без этой сделки (поздние операции уже учтены)
      const available = Math.max(0, cur - oldDelta);

      let newDelta = 0;
      let after = cur;
      if (src.kind === 'buy') {
        next.paid = next.price * next.qty;
        next.got = 0;
        next.profit = 0;
        newDelta = next.qty;
        after = Math.max(0, cur - oldDelta + newDelta);
      } else if (src.kind === 'sell') {
        const unit = src.costUnit ?? (src.qty > 0 ? src.paid / src.qty : next.price);
        next.costUnit = unit;
        const costQty = Math.min(next.qty, available);
        next.paid = unit * costQty;
        next.profit = next.got - next.paid;
        newDelta = costQty === 0 ? 0 : -costQty;
        after = Math.max(0, available + newDelta);
      } else if (src.kind === 'inventory') {
        next.paid = 0;
        next.got = 0;
        next.profit = 0;
        if (next.qty >= 0) {
          newDelta = next.qty;
          after = Math.max(0, cur - oldDelta + newDelta);
        } else {
          newDelta = Math.max(-available, next.qty);
          next.qty = newDelta;
          after = Math.max(0, available + newDelta);
        }
        next.price = Math.max(0, next.price);
      } else {
        // поправка капитала: сумма и знак не редактируются, сохраняем как было
        next.qty = src.qty;
        next.price = src.price;
        next.paid = src.paid;
        next.got = src.got;
        next.profit = 0;
        newDelta = 0;
        after = cur;
      }
      next.stockDelta = newDelta;

      const items = item
        ? state.items.map((i) => (i.id === item.id ? { ...i, stock: after } : i))
        : state.items;
      return { ...state, items, deals: state.deals.map((d) => (d.id === action.id ? next : d)) };
    }
    case 'repeatDeal': {
      const src = state.deals.find((d) => d.id === action.id);
      if (!src || src.kind === 'other') return state;
      const item = src.itemId ? state.items.find((i) => i.id === src.itemId) : undefined;
      if (!item) return state;
      const deal: Deal = { ...src, id: action.newId ?? uid(), ts: Date.now() };
      let delta = 0;
      if (deal.kind === 'buy') {
        delta = deal.qty;
      } else if (deal.kind === 'sell') {
        const costUnit = avgBuyPrice(state.deals, item.id) ?? item.buy;
        const available = Math.max(0, item.stock);
        const costQty = Math.min(deal.qty, available);
        deal.costUnit = costUnit;
        deal.paid = costUnit * costQty;
        deal.profit = deal.got - deal.paid;
        delta = costQty === 0 ? 0 : -costQty;
      } else if (deal.kind === 'inventory') {
        delta = Math.max(-Math.max(0, item.stock), deal.qty);
        deal.qty = delta;
      }
      deal.stockDelta = delta;
      return {
        ...state,
        items: state.items.map((i) =>
          i.id === item.id ? { ...i, stock: Math.max(0, i.stock + delta) } : i,
        ),
        deals: [deal, ...state.deals],
      };
    }
    case 'stockAdjust': {
      const item = state.items.find((i) => i.id === action.itemId);
      const delta = Math.trunc(action.delta);
      if (!item || delta === 0) return state;
      const nextStock = Math.max(0, item.stock + delta);
      const applied = nextStock - item.stock;
      if (applied === 0) return state;
      const deal: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'inventory',
        channel: 'direct',
        itemId: item.id,
        itemName: item.name,
        qty: applied,
        price: 0,
        paid: 0,
        got: 0,
        profit: 0,
        stockDelta: applied,
        note: action.note?.trim() || undefined,
      };
      return {
        ...state,
        items: state.items.map((i) => (i.id === item.id ? { ...i, stock: nextStock } : i)),
        deals: [deal, ...state.deals],
      };
    }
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
      const deal: Deal = {
        id: uid(),
        ts: Date.now(),
        kind: 'other',
        channel: 'direct',
        itemName: '',
        qty: 0,
        price: 0,
        paid: action.delta < 0 ? -action.delta : 0,
        got: action.delta > 0 ? action.delta : 0,
        profit: 0,
        stockDelta: 0,
        note: action.note?.trim() || undefined,
      };
      return { ...state, deals: [deal, ...state.deals] };
    }
    case 'setBuyRow': {
      // новая строка наследует сохранённую цену закупки: ввод количества
      // не должен обнулять цену (и цену в объявлениях)
      const item = state.items.find((i) => i.id === action.id);
      const prev = state.draft.buyRows[action.id] ?? { price: item?.buy ?? 0, qty: 0 };
      const next = { ...prev, ...action.patch };
      next.price = Math.max(0, next.price);
      next.qty = Math.max(0, Math.floor(next.qty));
      return {
        ...state,
        draft: { ...state.draft, buyRows: { ...state.draft.buyRows, [action.id]: next } },
      };
    }
    case 'clearBuyQty': {
      const buyRows: AppState['draft']['buyRows'] = {};
      for (const [id, row] of Object.entries(state.draft.buyRows)) buyRows[id] = { ...row, qty: 0 };
      return { ...state, draft: { ...state.draft, buyRows } };
    }
    case 'setSellDraft':
      return { ...state, draft: { ...state.draft, sell: action.draft } };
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
      document.documentElement.dataset.motion = state.settings.smoothMotion ? 'on' : 'off';
    };
    // плавный кроссфейд всех цветов при смене темы/акцента (View Transitions, Chromium).
    // старт нового перехода во время старого — норма: его отмену (AbortError) глушим,
    // иначе она всплывает unhandled-рекцией на весь экран
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    if (state.settings.smoothMotion && typeof doc.startViewTransition === 'function') {
      doc.startViewTransition(apply).finished.catch(() => {});
    } else apply();
  }, [state.settings.theme, state.settings.accent, state.settings.smoothMotion]);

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
