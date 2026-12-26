/** Ссылки «Поддержать разработчика».
 *  CloudTips — RU (СБП/карта), Boosty — RU (разово/подписка).
 *  TON и Ko-fi добавим отдельно после подтверждения.
 */
export interface SupportLink {
  id: 'cloudtips' | 'boosty' | 'kofi' | 'ton';
  label: string;
  url: string;
}

export const SUPPORT_LINKS: SupportLink[] = [
  {
    id: 'cloudtips',
    label: 'CloudTips',
    url: 'https://pay.cloudtips.ru/p/da619142',
  },
  {
    id: 'boosty',
    label: 'Boosty',
    url: 'https://boosty.to/mrtokotoko',
  },
];
