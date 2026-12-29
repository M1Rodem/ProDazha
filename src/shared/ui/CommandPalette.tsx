import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import { matchesSearch } from '@/shared/lib/search';
import { useDialog } from '@/shared/lib/useDialog';
import { RECENT_ITEMS_KEY } from '@/shared/lib/storage-keys';
import { Icon, type IconName } from '@/shared/ui/Icon';
import './palette.css';

/** недавние предметы (id), которые открывали на Складе или Продаже */
function loadRecentIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_ITEMS_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export interface PaletteTab {
  id: string;
  title: string;
  sub: string;
  icon: IconName;
}

export interface PaletteItem {
  id: string;
  name: string;
}

interface Cmd {
  key: string;
  group: string;
  icon: IconName;
  title: string;
  sub?: string;
  /** дополнительные слова для поиска (синонимы/опечатки/англ.) */
  kw?: string;
  run(): void;
}

interface Props {
  open: boolean;
  onClose(): void;
  tabs: PaletteTab[];
  items: PaletteItem[];
  onGoTab(tabId: string): void;
  onGoStockItem(id: string): void;
  onGoSellItem(id: string): void;
  onOpenCalculator(): void;
  onUndo(): void;
  onSupport(): void;
  /** «Добавить предмет» — Настройки → Товары */
  onAddItem(): void;
  onExportJournal(): void;
  onOpenTutorial(): void;
  onSwitchLang(): void;
  onCollapseTray(): void;
}

/** Палитра команд (Ctrl+K): вкладки, предметы, быстрые действия */
export default function CommandPalette({
  open,
  onClose,
  tabs,
  items,
  onGoTab,
  onGoStockItem,
  onGoSellItem,
  onOpenCalculator,
  onUndo,
  onSupport,
  onAddItem,
  onExportJournal,
  onOpenTutorial,
  onSwitchLang,
  onCollapseTray,
}: Props): ReactElement {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const [openTick, setOpenTick] = useState(0);
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentIds());
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialog(panelRef, open, onClose);

  useEffect(() => {
    if (open) {
      setQ('');
      setCursor(0);
      setOpenTick((v) => v + 1);
      setRecentIds(loadRecentIds());
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const commands = useMemo<Cmd[]>(() => {
    const out: Cmd[] = [];
    for (const tab of tabs) {
      out.push({
        key: `tab-${tab.id}`,
        group: t.palette.tabs,
        icon: tab.icon,
        title: tab.title,
        sub: tab.sub,
        run: () => onGoTab(tab.id),
      });
    }
    for (const item of items) {
      out.push({
        key: `stock-${item.id}`,
        group: t.palette.items,
        icon: 'warehouse',
        title: item.name,
        sub: t.palette.itemStock,
        run: () => onGoStockItem(item.id),
      });
      out.push({
        key: `sell-${item.id}`,
        group: t.palette.items,
        icon: 'trend',
        title: item.name,
        sub: t.palette.itemSell,
        run: () => onGoSellItem(item.id),
      });
    }
    out.push(
      {
        key: 'add-item',
        group: t.palette.actions,
        icon: 'plus',
        title: t.palette.addItem,
        sub: t.palette.addItemSub,
        kw: 'добавить предмет новый товар создать add item new create',
        run: () => onAddItem(),
      },
      {
        key: 'calc',
        group: t.palette.actions,
        icon: 'calc',
        title: t.common.calculator,
        sub: 'Ctrl+Shift+C',
        run: () => onOpenCalculator(),
      },
      {
        key: 'undo',
        group: t.palette.actions,
        icon: 'swap',
        title: t.palette.undo,
        sub: 'Ctrl+Z',
        run: () => onUndo(),
      },
      {
        key: 'support',
        group: t.palette.actions,
        icon: 'heart',
        title: t.app.supportDev,
        sub: 'CloudTips · Boosty',
        kw: 'поддержать разработчика поддержка поддержкать донат донаты помощь cloudtips boosty donate support developer funding',
        run: () => onSupport(),
      },
      {
        key: 'export-journal',
        group: t.palette.actions,
        icon: 'save',
        title: t.journal.export,
        sub: t.palette.exportJournalSub,
        kw: 'экспорт csv журнал сохранить выгрузить export journal csv save',
        run: () => onExportJournal(),
      },
      {
        key: 'tutorial',
        group: t.palette.actions,
        icon: 'book',
        title: t.onboarding.reopen,
        sub: t.onboarding.subtitle,
        kw: 'обучение туториал подсказки помощь гайд onboarding tutorial help guide',
        run: () => onOpenTutorial(),
      },
      {
        key: 'switch-lang',
        group: t.palette.actions,
        icon: 'swap',
        title: t.palette.switchLang,
        sub: t.palette.switchLangSub,
        kw: 'язык english русский language lang switch',
        run: () => onSwitchLang(),
      },
      {
        key: 'tray',
        group: t.palette.actions,
        icon: 'down',
        title: t.palette.collapseTray,
        sub: t.palette.collapseTraySub,
        kw: 'трей свернуть скрыть окно tray minimize hide collapse',
        run: () => onCollapseTray(),
      },
    );
    return out;
  }, [
    tabs,
    items,
    t,
    onGoTab,
    onGoStockItem,
    onGoSellItem,
    onOpenCalculator,
    onUndo,
    onSupport,
    onAddItem,
    onExportJournal,
    onOpenTutorial,
    onSwitchLang,
    onCollapseTray,
  ]);

  const recentCmds = useMemo<Cmd[]>(() => {
    const out: Cmd[] = [];
    for (const id of recentIds) {
      const item = items.find((i) => i.id === id);
      if (!item) continue;
      out.push(
        {
          key: `recent-stock-${id}`,
          group: t.palette.recent,
          icon: 'warehouse',
          title: item.name,
          sub: t.palette.itemStock,
          run: () => onGoStockItem(id),
        },
        {
          key: `recent-sell-${id}`,
          group: t.palette.recent,
          icon: 'trend',
          title: item.name,
          sub: t.palette.itemSell,
          run: () => onGoSellItem(id),
        },
      );
    }
    return out.slice(0, 6);
  }, [recentIds, items, t, onGoStockItem, onGoSellItem]);

  const filtered = useMemo(() => {
    const needle = q.trim();
    if (!needle)
      return [
        ...recentCmds,
        ...commands.filter(
          (c) => c.group === t.palette.tabs || c.group === t.palette.actions,
        ),
      ];
    return commands.filter((c) =>
      matchesSearch(`${c.title} ${c.sub ?? ''} ${c.kw ?? ''} ${c.group}`, needle),
    );
  }, [commands, q, t, recentCmds]);

  useEffect(() => {
    setCursor(0);
  }, [q]);

  useEffect(() => {
    const el = listRef.current?.children[cursor] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!open) return <></>;

  function run(c: Cmd): void {
    onClose();
    c.run();
  }

  function onKeyDown(e: React.KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const c = filtered[cursor];
      if (c) run(c);
    }
  }

  return (
    <div className="palette-overlay" onClick={onClose}>
      <div
        ref={panelRef}
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label={t.palette.hint}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="palette-input-row">
          <Icon name="search" size={16} />
          <input
            ref={inputRef}
            className="in palette-input"
            placeholder={t.palette.placeholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <kbd className="palette-kbd">Esc</kbd>
        </div>
        <div className="palette-list" ref={listRef}>
          {filtered.length === 0 && <div className="palette-empty">{t.palette.noMatch}</div>}
          {filtered.map((c, i) => (
            <button
              key={`${openTick}-${c.key}`}
              className={`palette-item ${i === cursor ? 'hl' : ''}`}
              style={i < 8 ? { animationDelay: `${i * 14}ms` } : undefined}
              onMouseEnter={() => setCursor(i)}
              onClick={() => run(c)}
            >
              <span className="palette-icon">
                <Icon name={c.icon} size={16} />
              </span>
              <span className="palette-text">
                <b>{c.title}</b>
                {c.sub && <span className="muted">{c.sub}</span>}
              </span>
              <span className="palette-group muted">{c.group}</span>
            </button>
          ))}
        </div>
        <div className="palette-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {t.palette.hintSelect}
          </span>
          <span>
            <kbd>Enter</kbd> {t.palette.hintOpen}
          </span>
          <span>
            <kbd>Esc</kbd> {t.palette.hintClose}
          </span>
        </div>
      </div>
    </div>
  );
}
