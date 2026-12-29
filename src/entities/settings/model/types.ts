export type Theme = 'dark' | 'light' | 'emission' | 'snow' | 'darkNew' | 'lightNew' | 'emissionNew' | 'snowNew';
export type Accent = 'amber' | 'green' | 'cyan' | 'red' | 'pink' | 'amberNew' | 'greenNew' | 'cyanNew' | 'redNew' | 'pinkNew';
export type AdsSource = 'buy' | 'sell' | 'net';
export type AdsRound = 'exact' | 'hundred' | 'thousand';

export interface Settings {
  /** комиссия аукциона, 0..1 */
  commission: number;
  currency: string;
  theme: Theme;
  accent: Accent;
  startCapital: number;
  region: string;
  /** автообновление аукциона, сек (0 = выкл) */
  autoRefreshSec: number;
  /** объявления: строковый генератор */
  adsHeader: string;
  adsRepeats: number;
  adsSource: AdsSource;
  adsRound: AdsRound;
  /** объявления по предметам: шаблон */
  adTemplate: string;
  /** цель профита на день (0 = выключена) */
  targetDaily: number;
  /** Сворачивать в трей при закрытии (как Discord) */
  trayOnClose: boolean;
  /** Скрыть кнопку «Поддержать разработчика» в сайдбаре */
  hideSupportSidebar: boolean;
  /** Автобэкап каждые 10 минут */
  autoBackup: boolean;
  /** Бейджи незаписанных данных на вкладках */
  showBadges: boolean;
  /** Плавные анимации интерфейса */
  smoothMotion: boolean;
}
