# ProDazha

Торговый терминал для перекупа подарков в STALZONE. Закупка, склад, продажа, журнал и
объявления — всё в одном окне, всё на твоём компьютере. Данные никуда не уходят: это
локальное приложение, а не сайт с аккаунтом.

Скачать установщик: [Releases](https://github.com/M1Rodem/ProDazha/releases) · Windows 10/11

[![CloudTips](https://img.shields.io/badge/CloudTips-Поддержать-2e7df6?style=for-the-badge)](https://pay.cloudtips.ru/p/da619142)
[![Boosty](https://img.shields.io/badge/Boosty-Поддержать-f26522?style=for-the-badge)](https://boosty.to/mrtokotoko)
[![GitHub](https://img.shields.io/badge/GitHub-звёзды_и_отзывы-181717?style=for-the-badge&logo=github)](https://github.com/M1Rodem/ProDazha)

---

## Что умеет

| Раздел | Зачем он |
| --- | --- |
| Дашборд | Капитал, вложения, ожидаемый профит, прибыль за день и кривая капитала |
| Скупка | Прайс закупки: цена и кол-во по позициям, итог «к оплате продавцу», запись в склад |
| Склад | Остатки, средняя закупка, «дней в остатке», приход и списание операциями |
| Продажа | Лотами или поштучно, «чистыми» или «платит покупатель», комиссия на сделку |
| Аукцион | Заготовка под живые цены Stalzone (появится позже) |
| Журнал | Все операции, фильтры, кривая профита, правка и повтор сделки, экспорт CSV |
| Объявления | Строка для чата `СКУПАЮ … 16.000|8.000|4.000` и шаблоны по предметам |
| Настройки | Товары, вид, данные и «О приложении» — четыре вкладки с поиском |

Ввод понимает формат игрового чата: `12к`, `1.5кк`, `16.000`, даже `12000*3`. В Скупке
`Ctrl+V` разбирает сообщение продавца вида «Огромный подарок 12к x3» и сам заполняет строки.

---

## Интерфейс на русском

### Дашборд

Четыре плитки (капитал, вложения, ожидаемый профит, прибыль за сегодня), цель на день с
прогрессом и кривая капитала. Наведи на точку кривой — увидишь, какая сделка её сдвинула.

![Дашборд](docs/screenshots/Ru/1.Dash.png)

### Калькулятор

Отдельное окно в стиле iPhone: физическая клавиатура работает, история расчётов выезжает
справа. Тема и язык подхватываются из главного окна.

![Калькулятор](docs/screenshots/Ru/2.calculator.png)

### Скупка

Таблица прайса: цена закупки, кол-во, сумма и маржа по каждой позиции. `Enter` ведёт вниз
по столбцу, `Tab` — вправо. Итог копируется одной кнопкой, запись закупки обновляет склад,
капитал и среднюю цену.

![Скупка](docs/screenshots/Ru/3.skupka.png)

### Склад

Карточки позиций: остаток, средняя закупка, вложения и ожидаемый профит. Остаток меняется
не правкой числа, а операциями прихода (＋) и списания (корзина) с причиной — так журнал и
капитал остаются честными.

![Склад](docs/screenshots/Ru/4.sklad.png)

### История предмета

Клик по графику на карточке открывает кривые закупок и продаж по датам, средние цены,
себестоимость и профит за всё время. Отсюда же — кнопки «Записать закупку» и «Продать».

![История предмета](docs/screenshots/Ru/5.history%20items.png)

### Продажа

Канал (аукцион или прямая), кол-во чипами или своим числом, сумма «чистыми» или «платит
покупатель», за сделку или за штуку. Комиссия задаётся для конкретной сделки и не трогает
общую настройку. Продажа сверх склада уходит транзитом — остаток станет нулём.

![Продажа](docs/screenshots/Ru/6.prodazha.png)

### Аукцион

Раздел в разработке: живые лоты и история цен появятся в следующих версиях.

![Аукцион](docs/screenshots/Ru/7.auction.png)

### Журнал

Все операции с фильтрами по типу, каналу, предмету и дню, чипы «Сегодня» и «Вчера», итог
месяца и кривая профита. Любую сделку можно изменить или повторить сегодняшним числом.

![Журнал](docs/screenshots/Ru/8.journal.png)

### Объявления: прайс-строка

Строка для чата собирается из прайса сама: заголовок, источник цен, округление и повторы.

![Объявления](docs/screenshots/Ru/9.ads.png)

### Объявления: по предметам

Шаблоны с подстановками `{name}`, `{buy}`, `{sell}`, `{lot}`, `{net}`, `{cur}` — и кнопка
«Копировать» у каждого предмета.

![Объявления по предметам](docs/screenshots/Ru/9.2.ads.png)

### Настройки: товары

Каталог предметов игры (поиск по названию, ID и иконка подставляются сами) и добавление
вручную. Предметы добавляются только здесь.

![Настройки товары](docs/screenshots/Ru/10.settings.png)

### Настройки: вид

Валюта, тема и акцент. Переключается мгновенно, с плавным перекрашиванием интерфейса.

![Настройки вид](docs/screenshots/Ru/10.2.settings.png)

### Настройки: данные

Конфиг в файл и обратно, папка данных, сброс, сворачивание в трей и автобэкапы: хранятся
последние 5 копий, новая вытесняет самую старую.

![Настройки данные](docs/screenshots/Ru/10.3.settings.png)

### Настройки: о приложении

Версия, движок, источники данных и блок «Поддержать разработчика» — те же карточки, что и
кнопка в сайдбаре.

![Настройки о приложении](docs/screenshots/Ru/10.4.settings.png)

### Палитра команд

`Ctrl+K` открывает поиск по вкладкам, предметам и действиям: набери «продать» или имя
предмета — и попадёшь куда нужно без мыши.

![Палитра команд](docs/screenshots/Ru/11.search.png)

### Обучение

При первом запуске — 7 коротких шагов с переходом прямо на нужный экран и таблицей горячих
клавиш в конце. Открыть повторно можно кнопкой «Обучение» в сайдбаре.

![Обучение](docs/screenshots/Ru/12.obuchenie.png)

### Все предметы

Переименование, ID аукциона, активность, своя иконка и порядок перетаскиванием. Неактивный
предмет скрывается со всех вкладок, но не удаляется.

![Все предметы](docs/screenshots/Ru/13.vse-predmeti.png)

---

## Тот же интерфейс на английском

Язык переключается одной кнопкой в сайдбаре и запоминается. Меняется всё: вкладки,
подсказки, обучение и даже заголовок окна калькулятора.

| Дашборд | Скупка |
| --- | --- |
| ![Dashboard EN](docs/screenshots/EU/1.Dash.png) | ![Buying EN](docs/screenshots/EU/3.skupka.png) |

| Калькулятор | Склад |
| --- | --- |
| ![Calculator EN](docs/screenshots/EU/2.calculator.png) | ![Stock EN](docs/screenshots/EU/4.sklad.png) |

| История предмета | Продажа |
| --- | --- |
| ![Item history EN](docs/screenshots/EU/5.history-items.png) | ![Selling EN](docs/screenshots/EU/6.prodazha.png) |

| Аукцион | Журнал |
| --- | --- |
| ![Auction EN](docs/screenshots/EU/7.auction.png) | ![Journal EN](docs/screenshots/EU/8.journal.png) |

| Объявления | Объявления по предметам |
| --- | --- |
| ![Ads EN](docs/screenshots/EU/9.ads.png) | ![Ads per item EN](docs/screenshots/EU/9.2.ads.png) |

| Настройки: товары | Настройки: вид |
| --- | --- |
| ![Settings items EN](docs/screenshots/EU/10.settings.png) | ![Settings look EN](docs/screenshots/EU/10.2.settings.png) |

| Настройки: данные | Настройки: о приложении |
| --- | --- |
| ![Settings data EN](docs/screenshots/EU/10.3.settings.png) | ![Settings about EN](docs/screenshots/EU/10.4.settings.png) |

| Палитра команд | Обучение |
| --- | --- |
| ![Palette EN](docs/screenshots/EU/11.search.png) | ![Tutorial EN](docs/screenshots/EU/12.obuchenie.png) |

Все предметы:

![All items EN](docs/screenshots/EU/13.vse-predmeti.png)

---

## Темы и акценты

Четыре темы — «Зона», «Выброс», «Снежная буря», «Светлая» — и пять акцентов: Янтарь,
Радиация, Артефакт, Кровь, Изнанка. Комбинаций двадцать, интерфейс перекрашивается целиком.

### Русский

| Тёмная · Янтарь | Тёмная · Радиация |
| --- | --- |
| ![Тёмная янтарь](docs/screenshots/Theams/Ru/dark+yantar.png) | ![Тёмная радиация](docs/screenshots/Theams/Ru/dark+rad.png) |

| Выброс · Кровь | Выброс · Радиация |
| --- | --- |
| ![Выброс кровь](docs/screenshots/Theams/Ru/Vibros+blood.png) | ![Выброс радиация](docs/screenshots/Theams/Ru/vibros+rad.png) |

| Светлая · Кровь | Светлая · Изнанка |
| --- | --- |
| ![Светлая кровь](docs/screenshots/Theams/Ru/svetlaya+blood.png) | ![Светлая изнанка](docs/screenshots/Theams/Ru/svetlaya+iznanka.png) |

| Снежная · Артефакт | Снежная · Изнанка |
| --- | --- |
| ![Снежная артефакт](docs/screenshots/Theams/Ru/Snow+art.png) | ![Снежная изнанка](docs/screenshots/Theams/Ru/Snow+iznanka.png) |

### English

| Dark · Amber | Dark · Radiation |
| --- | --- |
| ![Dark amber](docs/screenshots/Theams/Eu/dark+yantar.png) | ![Dark radiation](docs/screenshots/Theams/Eu/dark+rad.png) |

| Emission · Blood | Emission · Radiation |
| --- | --- |
| ![Emission blood](docs/screenshots/Theams/Eu/vibros+blood.png) | ![Emission radiation](docs/screenshots/Theams/Eu/vibros+rad.png) |

| Light · Blood | Light · Other Side |
| --- | --- |
| ![Light blood](docs/screenshots/Theams/Eu/svetlaya+blood.png) | ![Light other side](docs/screenshots/Theams/Eu/svetlaya+iznanka.png) |

| Snow · Artifact | Snow · Other Side |
| --- | --- |
| ![Snow artifact](docs/screenshots/Theams/Eu/snow+art.png) | ![Snow other side](docs/screenshots/Theams/Eu/Snow+iznanka.png) |

---

## Горячие клавиши

| Клавиши | Действие |
| --- | --- |
| `Ctrl+K` | палитра команд: вкладки, предметы, действия |
| `Alt+1…7` | переключить вкладку |
| `Ctrl+Enter` | записать текущую форму (Скупка или Продажа) |
| `Ctrl+Z` | отменить последнее действие |
| `Ctrl+Shift+C` | открыть калькулятор |
| `Enter` / `Tab` | в Скупке: вниз по столбцу / вправо по строке |
| `Ctrl+V` | в Скупке: разобрать текст продавца из буфера |

---

## Поддержать разработчика

ProDazha бесплатна и останется такой. Если приложение сэкономило тебе время — можно кинуть
копейку, это правда помогает не бросать проект.

[![CloudTips](https://img.shields.io/badge/CloudTips-для_России,_СБП_или_карта-2e7df6?style=for-the-badge)](https://pay.cloudtips.ru/p/da619142)
[![Boosty](https://img.shields.io/badge/Boosty-разово_или_подписка-f26522?style=for-the-badge)](https://boosty.to/mrtokotoko)

Те же кнопки есть внутри приложения: розовая в сайдбаре и блок «Поддержать разработчика»
в «Настройки → О приложении». Звезда на GitHub тоже считается поддержкой.

---

## Установка и сборка

Готовый установщик лежит в [Releases](https://github.com/M1Rodem/ProDazha/releases):
скачал, запустил, поставил галочки (ярлык на рабочем столе, в «Пуске», автозапуск) — и всё.
Обновления приложение ищет само: при новой версии предложит скачать установщик и
перезапустится, данные сохранятся.

Собрать из исходников (нужны Node.js, Rust-msvc и WebView2):

```
npm install
npm run tauri dev     # режим разработки
npm run tauri build   # exe и установщик в src-tauri/target/release
```

---

## Из чего сделано

Tauri 2 + React 19 + TypeScript, стили — чистый CSS без фреймворков. Сетевые запросы
(каталог предметов, обновления) идут через Rust на reqwest: так нет проблем с CORS и
DNS-таймаутами. Фронтенд собран по слоям (app → pages → features → entities → shared),
бэкенд — commands → services → infra → domain.

## Звёзды по времени

Если проект оказался полезен — звезда помогает другим перекупщикам его найти.

<a href="https://star-history.com/#M1Rodem/ProDazha&Date">
  <img src="https://api.star-history.com/svg?repos=M1Rodem/ProDazha&type=Date" alt="График звёзд ProDazha" width="480" />
</a>
