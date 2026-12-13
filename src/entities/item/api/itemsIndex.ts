import { invoke } from '@tauri-apps/api/core';
import type { Catalog } from '../model/types';

/** Каталог предметов stalzone-database (индекс, встроен в бинарь) */
export const loadItemsIndex = (): Promise<Catalog> => invoke<Catalog>('load_items_index');

/** Обновить индекс с GitHub (докачивает только новые предметы) */
export const updateItemsIndex = (): Promise<{ added: number; total: number; index: Catalog }> =>
  invoke('update_items_index');
