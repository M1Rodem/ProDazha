/**
 * Словарь интерфейса. Новый язык = копия этого файла с переводом
 * (например en.ts) + регистрация в index.ts.
 */
export const ru = {
  nav: {
    dashboard: 'Дашборд',
    dashboardSub: 'Важные данные и графики',
    buy: 'Скупка',
    buySub: 'Цены → итог → копировать продавцу',
    stock: 'Склад',
    stockSub: 'Что закуплено и что ждёт продажи',
    sell: 'Продажа',
    sellSub: 'Лотами на аукционе → профит',
    auction: 'Аукцион',
    auctionSub: 'Живые цены Stalzone',
    journal: 'Журнал',
    journalSub: 'История операций',
    ads: 'Объявления',
    adsSub: 'Тексты для чата в один клик',
    settings: 'Настройки',
    settingsSub: 'Аукцион, комиссия, тема, данные',
  },
  common: {
    done: 'Готово',
    cancel: 'Отмена',
    save: 'Сохранить',
    delete: 'Удалить',
    close: 'Закрыть',
    refresh: 'Обновить',
    copy: 'Копировать',
    empty: 'Пусто',
  },
  app: {
    title: 'PRODAZHA',
    subtitle: 'торговый терминал',
    footer: 'все данные локально',
  },
} as const;

export type Dictionary = typeof ru;
