import { invoke } from '@tauri-apps/api/core';
import type { Catalog, Settings } from '../types';

export type { Catalog };

export interface Lot {
  itemId: string;
  amount: number;
  startPrice: number;
  buyoutPrice: number;
  startTime: string;
  endTime: string;
}

export interface LotsResp {
  total: number;
  lots: Lot[];
}

export interface HistoryPoint {
  amount: number;
  price: number;
  time: string;
}

export interface HistoryResp {
  total: number;
  prices: HistoryPoint[];
}

/** GET к серверу ProDazha через Rust-бэкенд (CORS и DNS спрятаны там).
 *  Источники данных, ключи и расчёты живут на сервере — клиент только получает ответ. */
export async function serverGet<T>(endpoint: string): Promise<T> {
  return invoke<T>('server_get', { endpoint });
}

export const fetchLots = (s: Settings, itemId: string, limit = 20): Promise<LotsResp> =>
  serverGet<LotsResp>(`${s.region}/auction/${itemId}/lots?limit=${limit}`);

export const fetchHistory = (s: Settings, itemId: string): Promise<HistoryResp> =>
  serverGet<HistoryResp>(`${s.region}/auction/${itemId}/history`);

/** Каталог предметов stalzone-database (индекс, встроен в бинарь) */
export const loadItemsIndex = (): Promise<Catalog> => invoke<Catalog>('load_items_index');

/** Обновить индекс с GitHub (докачивает только новые предметы) */
export const updateItemsIndex = (): Promise<{ added: number; total: number; index: Catalog }> =>
  invoke('update_items_index');
