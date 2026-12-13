import { invoke } from '@tauri-apps/api/core';

/**
 * Адрес сервера ProDazha (кэш данных рынка, рекомендации цен, Pro-доступ).
 * Ключи и интеграции с источниками данных живут только на сервере.
 */
export const SERVER_URL = 'https://prodazha-api.staro.workers.dev';

/** GET к серверу ProDazha через Rust-бэкенд (CORS и DNS спрятаны там).
 *  Источники данных, ключи и расчёты живут на сервере — клиент только получает ответ. */
export async function serverGet<T>(endpoint: string): Promise<T> {
  return invoke<T>('server_get', { endpoint });
}
