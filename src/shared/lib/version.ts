import { getVersion } from '@tauri-apps/api/app';

let cached: string | null = null;

/** Версия приложения — один источник для сайдбара, «О приложении» и апдейтера */
export function appVersion(): Promise<string> {
  if (cached) return Promise.resolve(cached);
  return getVersion().then((v) => {
    cached = v;
    return v;
  });
}
