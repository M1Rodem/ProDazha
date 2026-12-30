# ProDazha

**Language:** [Русский](README.md) · [**English**](README_en.md)

A trade terminal for reselling in STALZONE — works for any items, not just gifts. Buying,
stock, selling, journal and ads — everything in one window, everything on your PC. Your
data never leaves the machine: this is a local desktop app, not a website with an account.

Download the installer: [Releases](https://github.com/M1Rodem/ProDazha/releases) · Windows 10/11 ![Downloads](https://img.shields.io/github/downloads/M1Rodem/ProDazha/total) ![Version](https://img.shields.io/badge/version-1.1.2-2e7df6)

[![CloudTips](https://img.shields.io/badge/CloudTips-Support-2e7df6?style=for-the-badge)](https://pay.cloudtips.ru/p/da619142)
[![Boosty](https://img.shields.io/badge/Boosty-Support-f26522?style=for-the-badge)](https://boosty.to/mrtokotoko)
[![GitHub](https://img.shields.io/badge/GitHub-stars_&_feedback-181717?style=for-the-badge&logo=github)](https://github.com/M1Rodem/ProDazha)

---

## What's new in 1.1.2

- **Motion:** smooth transitions, directed tutorial steps, tactile feedback in Selling,
  Buying, Stock and the Calculator, KPI count-ups and toast pause on hover.
- **Performance:** instant tooltips with no sticking, heavy count-ups removed from large
  pages and redundant transform layers gone — no blur or lag.
- **Themes:** the 4 base themes and 5 accents are back — 20 combinations, the whole
  interface recolors.
- **Settings:** a new "App" tab — minimize to tray, auto backups, badges, smooth animations
  and the support button in the sidebar.
- **UX fixes:** Journal (centered Operation column, smooth curve and saved state), Stock,
  Buying, Selling, Calculator and the All items table.

---

## What it does

| Section | What it's for |
| --- | --- |
| Dashboard | Capital, investments, expected profit, today's profit and the capital curve |
| Buying | Buy price list: price and qty per item, total to pay the seller, record to stock |
| Stock | Quantities, average buy price, days in stock, intake and write-off operations |
| Selling | Auction or direct deal, "net received" or "buyer pays", commission per deal |
| Auction | Live prices and demand hints — coming later as a paid part |
| Journal | All operations, filters, profit curve, edit and repeat a deal, CSV export |
| Ads | Chat line `BUYING … 16.000|8.000|4.000` and templates per item |
| Settings | Items, app, look, data and About — five tabs with search |

Input understands the in-game chat format: `12k`, `1.5kk`, `16.000`, even `12000*3`. On the
Buying screen, `Ctrl+V` parses a seller's message like "Huge gift 12k x3" and fills the rows.

---

## Interface

### Dashboard

Four tiles (capital, invested, expected profit, today's profit), a daily goal with a progress
bar and the capital curve. Hover a point on the curve to see which deal moved it.

![Dashboard](docs/screenshots/EU/1.Dash.png)

### Calculator

A separate window in iPhone style: the physical keyboard works, calculation history slides
out on the right. Theme and language follow the main window.

![Calculator](docs/screenshots/EU/2.calculator.png)

### Buying

The price list table: buy price, quantity, sum and margin per position. `Enter` moves down
the column, `Tab` moves right. The total is copied with one button, recording the purchase
updates stock, capital and average price.

![Buying](docs/screenshots/EU/3.skupka.png)

### Stock

Item cards: quantity, average buy price, invested amount and expected profit. Stock is
changed not by editing a number but by intake (＋) and write-off (bin) operations with a
reason — so the journal and capital stay honest.

![Stock](docs/screenshots/EU/4.sklad.png)

### Item history

Click the chart icon on a card to open buy and sell price curves by date, average prices,
cost basis and all-time profit. The "Record purchase" and "Sell" buttons are right there.

![Item history](docs/screenshots/EU/5.history-items.png)

### Selling

Channel (auction or direct), quantity via chips or your own number, amount as "net received"
or "buyer pays", per deal or per unit. The commission is set for this deal only and does not
touch the global setting. Selling above stock goes in transit — stock becomes zero.

![Selling](docs/screenshots/EU/6.prodazha.png)

### Auction

Work in progress. Live lots, price history and hints on what is in demand will come later —
already as a paid part of the app. Servers, lot history storage and calculations take
resources, and a free app does not cover them.

![Auction](docs/screenshots/EU/7.auction.png)

### Journal

All operations with filters by type, channel, item and day, Today and Yesterday chips, the
month total and the profit curve. Any deal can be edited or repeated with today's date.

![Journal](docs/screenshots/EU/8.journal.png)

### Ads: price line

The chat line is assembled from the price list: header, price source, rounding and repeats.

![Ads](docs/screenshots/EU/9.ads.png)

### Ads: per item

Templates with `{name}`, `{buy}`, `{sell}`, `{lot}`, `{net}`, `{cur}` placeholders — and a
Copy button for every item.

![Ads per item](docs/screenshots/EU/9.2.ads.png)

### Settings: items

The in-game item catalog (search by name, ID and icon are filled automatically) and manual
adding. Items are added only here.

![Settings items](docs/screenshots/EU/10.settings.png)

### Settings: app

Minimize to tray on close, auto backups every 10 minutes, icon badges, smooth animations
and the "Support the developer" button in the sidebar — every switch has a hint.

![Settings app](docs/screenshots/EU/10.1.settings.png)

### Settings: look

Currency, theme and accent. Switches instantly, with a smooth interface recolor.

![Settings look](docs/screenshots/EU/10.2.settings.png)

### Settings: data

Config to file and back, data folder and reset. Auto backups keep the last 5 copies, a new
one drops the oldest.

![Settings data](docs/screenshots/EU/10.3.settings.png)

### Settings: about

Version, engine, data sources and the "Support the developer" block — the same cards as the
sidebar button.

![Settings about](docs/screenshots/EU/10.4.settings.png)

### Command palette

`Ctrl+K` opens search across tabs, items and actions: type "sell" or an item name and land
where you need without touching the mouse.

![Command palette](docs/screenshots/EU/11.search.png)

### Tutorial

On first launch — 7 short steps with a jump straight to the right screen and a hotkey table
at the end. Reopen it any time with the Tutorial button in the sidebar.

![Tutorial](docs/screenshots/EU/12.obuchenie.png)

### All items

Renaming, auction ID, active flag, custom icon and drag-to-reorder. An inactive item is
hidden from every tab but not deleted.

![All items](docs/screenshots/EU/13.vse-predmeti.png)

---

## Themes and accents

Four themes — "Zone", "Emission", "Snow storm" and "Light" — and five accents: Amber,
Radiation, Artifact, Blood, Other Side. Twenty combinations, the whole interface recolors.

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

## Hotkeys

| Keys | Action |
| --- | --- |
| `Ctrl+K` | command palette: tabs, items, actions |
| `Alt+1…7` | switch tab |
| `Ctrl+Enter` | record the current form (Buying or Selling) |
| `Ctrl+Z` | undo the last action |
| `Ctrl+Shift+C` | open the calculator |
| `Enter` / `Tab` | in Buying: down the column / right along the row |
| `Ctrl+V` | in Buying: parse the seller's text from the clipboard |

---

## Support the developer

ProDazha is free, and everything currently in it is free too. If the app saved you some
time, you can toss a coin — it really helps keep the project going.

[![CloudTips](https://img.shields.io/badge/CloudTips-Russia,_SBP_or_card-2e7df6?style=for-the-badge)](https://pay.cloudtips.ru/p/da619142)
[![Boosty](https://img.shields.io/badge/Boosty-one_time_or_subscription-f26522?style=for-the-badge)](https://boosty.to/mrtokotoko)
[![GitHub](https://img.shields.io/badge/GitHub-stars_&_feedback-181717?style=for-the-badge&logo=github)](https://github.com/M1Rodem/ProDazha)

The same buttons are inside the app: the pink one in the sidebar and the "Support the
developer" block in Settings → About. A GitHub star counts as support too.

The auction and related features will be paid: servers, lot history storage and calculations
take resources, and a free app does not cover them.

---

## Suggestions and bugs

Ideas or a bug — [GitHub Issues](https://github.com/M1Rodem/ProDazha/issues).

---

## Install and build

The ready installer is in [Releases](https://github.com/M1Rodem/ProDazha/releases):
download, run, tick the boxes (desktop shortcut, Start menu, autostart) — done. The app
checks for updates itself: on a new version it offers to download the installer and restarts,
your data is kept.

![Downloads](https://img.shields.io/github/downloads/M1Rodem/ProDazha/total)

Build from source (you need Node.js, Rust-msvc and WebView2):

```
npm install
npm run tauri dev     # development mode
npm run tauri build   # exe and installer in src-tauri/target/release
```

---

## Built with

Tauri 2 + React 19 + TypeScript, styles are plain CSS without frameworks. Network requests
(item catalog, updates) go through Rust with reqwest: no CORS issues or DNS timeouts. The
frontend is layered (app → pages → features → entities → shared), the backend is
commands → services → infra → domain.

## Stars over time

If the project helped you, a star makes it easier for other resellers to find.

<a href="https://www.star-history.com/?type=date&repos=M1Rodem%2FProDazha">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=M1Rodem/ProDazha&type=date&theme=dark&legend=top-left" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=M1Rodem/ProDazha&type=date&legend=top-left" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=M1Rodem/ProDazha&type=date&legend=top-left" />
 </picture>
</a>
