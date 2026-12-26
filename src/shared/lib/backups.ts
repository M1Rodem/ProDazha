import { invoke } from '@tauri-apps/api/core';

/** Создать бэкап текущего состояния.
 *  Используется перед опасными действиями (смена капитала, очистка журнала)
 *  и по таймеру простоя. Ошибка не фатальна — просто игнорируем. */
export async function backupNow(state: unknown): Promise<void> {
  try {
    await invoke('backups_create', { stateJson: JSON.stringify(state) });
  } catch {
    // нет доступа к папке и т.п. — просто не делаем бэкап
  }
}

/** Первый запуск после установки/обновления: если бэкапов ещё нет — создать
 *  сразу, не дожидаясь десяти минут простоя. Защита на случай миграций. */
export async function ensureInitialBackup(state: unknown): Promise<void> {
  try {
    const list = await invoke<unknown[]>('backups_list');
    if (Array.isArray(list) && list.length === 0) await backupNow(state);
  } catch {
    // ignore
  }
}
