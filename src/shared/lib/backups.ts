import { invoke } from '@tauri-apps/api/core';

/** Тихо создать бэкап текущего состояния.
 *  Используется перед опасными операциями (смена капитала, очистка журнала)
 *  и по таймеру простоя. Ошибки не критичны — молча игнорируем. */
export async function backupNow(state: unknown): Promise<void> {
  try {
    await invoke('backups_create', { stateJson: JSON.stringify(state) });
  } catch {
    // нет доступа к диску и т.п. — бэкап не критичен для работы
  }
}
