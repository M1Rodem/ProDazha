import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { SiBoosty } from 'react-icons/si';
import { useApp, normalizeState } from '@/entities/app-state';
import { useI18n, getLang } from '@/shared/i18n';

interface BackupInfo {
  file: string;
  created: string;
  deals: number;
  items: number;
  bytes: number;
}
import { loadItemsIndex, updateItemsIndex } from '@/entities/item/api/itemsIndex';
import { makeItem } from '@/entities/item/model/makeItem';
import type { Settings } from '@/entities/settings/model/types';
import { SUPPORT_LINKS } from '@/shared/lib/support';
import { matchesSearch } from '@/shared/lib/search';
import { CloudTipsLogo, GitHubLogo } from '@/shared/ui/SupportIcons';
import { appVersion } from '@/shared/lib/version';
import { toast } from '@/shared/lib/toast';
import { backupNow } from '@/shared/lib/backups';
import { invoke } from '@tauri-apps/api/core';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LogoTrefoil } from '@/shared/ui/LogoTrefoil';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import Select from '@/shared/ui/Select';
import Tooltip from '@/shared/ui/Tooltip';
import ItemPicker from '@/features/items-manager/ui/ItemPicker';
import ItemsManagerModal from '@/features/items-manager/ui/ItemsManagerModal';
import UpdaterCard from '@/features/updater/ui/UpdaterCard';
import { openUrl } from '@tauri-apps/plugin-opener';
import './settings.css';

const ACCENT_NAMES: Record<
  Settings['accent'],
  | 'accentAmber'
  | 'accentGreen'
  | 'accentCyan'
  | 'accentRed'
  | 'accentPink'
  | 'accentAmberNew'
  | 'accentGreenNew'
  | 'accentCyanNew'
  | 'accentRedNew'
  | 'accentPinkNew'
> = {
  amber: 'accentAmber',
  green: 'accentGreen',
  cyan: 'accentCyan',
  red: 'accentRed',
  pink: 'accentPink',
  amberNew: 'accentAmberNew',
  greenNew: 'accentGreenNew',
  cyanNew: 'accentCyanNew',
  redNew: 'accentRedNew',
  pinkNew: 'accentPinkNew',
};

type SettingsTab = 'items' | 'app' | 'look' | 'data' | 'about';

interface TabDef {
  id: SettingsTab;
  title: string;
  icon: IconName;
  /** ключевые слова для поиска по настройкам (рус + англ) */
  kw: string;
}

interface SettingsProps {
  /** переход из сайдбара «Поддержать разработчика»: открыть «О приложении» и проскроллить к блоку поддержки */
  focusSupport?: boolean;
  /** переход «Добавить предмет»: открыть «Товары» и подсветить блок добавления */
  focusAddItem?: boolean;
  onFocused?(): void;
}

function SupportBrandIcon({ id }: { id: string }): ReactElement {
  if (id === 'boosty') return <SiBoosty size={26} />;
  return <CloudTipsLogo size={30} />;
}

export default function SettingsPage({ focusSupport, focusAddItem, onFocused }: SettingsProps): ReactElement {
  const { state, dispatch, catalog, setCatalog } = useApp();
  const { t } = useI18n();
  const { settings, items, deals } = state;
  const [tab, setTab] = useState<SettingsTab>('items');
  const supportRef = useRef<HTMLDivElement>(null);
  const itemsCardRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [idxBusy, setIdxBusy] = useState(false);
  const [idxMsg, setIdxMsg] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [addMode, setAddMode] = useState<'catalog' | 'manual'>('catalog');
  const [ver, setVer] = useState('');
  const [positionsOpen, setPositionsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [restoreFile, setRestoreFile] = useState<string | null>(null);

  const tabs: TabDef[] = [
    {
      id: 'items',
      title: t.settings.tabItems,
      icon: 'warehouse',
      kw: 'предмет предметы каталог аукцион торговля item items catalog auction trade',
    },
    {
      id: 'app',
      title: t.settings.tabApp,
      icon: 'tune',
      kw: 'приложение трей бейджи анимации автобэкап поддержка сайдбар окно app tray badges animation autobackup support sidebar window',
    },
    {
      id: 'look',
      title: t.settings.tabLook,
      icon: 'gear',
      kw: 'тема акцент валюта внешний вид theme accent currency look appearance',
    },
    {
      id: 'data',
      title: t.settings.tabData,
      icon: 'save',
      kw: 'данные бэкап резервная копия конфиг трей сброс data backup config tray reset',
    },
    {
      id: 'about',
      title: t.settings.tabAbout,
      icon: 'book',
      kw: 'о приложении версия обновления github поддержать разработчика донат помощь поддержка cloudtips boosty about version updates support donate developer',
    },
  ];

  const needle = search.trim();
  // пустой поиск → активная вкладка; поиск → все разделы, где нашлось совпадение
  const show = (id: SettingsTab): boolean => {
    if (!needle) return tab === id;
    const def = tabs.find((x) => x.id === id);
    return matchesSearch(`${def?.title ?? ''} ${def?.kw ?? ''}`, needle);
  };
  const anyShown = tabs.some((x) => show(x.id));

  async function refreshBackups(): Promise<void> {
    try {
      setBackups(await invoke<BackupInfo[]>('backups_list'));
    } catch {
      // бэкапы недоступны — просто пустой список
    }
  }

  async function createBackup(): Promise<void> {
    try {
      await invoke('backups_create', { stateJson: JSON.stringify(state) });
      await refreshBackups();
      toast(t.settings.backupsCreated);
    } catch (e) {
      toast(`${t.settings.backupFail}: ${String(e)}`);
    }
  }

  async function doRestore(): Promise<void> {
    // локальная копия: setRestoreFile(null) закрывает модалку, но замыкание держит имя файла
    const file = restoreFile;
    setRestoreFile(null);
    if (!file) return;
    try {
      const json = await invoke<string>('backups_restore', { file });
      // валидация и замена состояния В ПАМЯТИ (dispatch import).
      // Раньше тут был localStorage.setItem + location.reload — но beforeunload-флеш
      // StateProvider перезаписывал восстановленный JSON старым состоянием,
      // и восстановление «не работало».
      const parsed = normalizeState(JSON.parse(json));
      if (!parsed) {
        toast(`${t.settings.restoreFail(t.settings.restoreBadFormat)}`);
        return;
      }
      dispatch({ type: 'import', state: parsed });
      toast(t.settings.restoreOk);
    } catch (e) {
      toast(`${t.settings.restoreFail(String(e))}`);
    }
  }

  async function deleteBackup(file: string): Promise<void> {
    try {
      await invoke('backups_delete', { file });
      await refreshBackups();
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void refreshBackups();
  }, []);

  useEffect(() => {
    appVersion()
      .then(setVer)
      .catch(() => setVer(''));
  }, []);

  // лениво грузим каталог, если ещё не загружен
  useEffect(() => {
    if (!catalog) {
      loadItemsIndex()
        .then(setCatalog)
        .catch((e) => setIdxMsg(t.settings.catalogFail(String(e))));
    }
  }, [catalog, setCatalog, t]);

  function flash(text: string): void {
    toast(text);
  }

  /** добавить предмет вручную (кнопкой или Enter в полях) */
  function addManual(): void {
    if (!manualName && !manualId) return;
    let name = manualName.trim();
    let category = '';
    if (manualId && catalog) {
      const found = catalog.items.find((x) => x.i === manualId);
      if (found) {
        if (!name) name = found.n;
        category = found.c;
      }
    }
    if (!name) name = manualId;
    dispatch({
      type: 'addItemWith',
      item: makeItem({ name, category, auctionId: manualId }, 1),
    });
    setManualId('');
    setManualName('');
    toast(t.settings.manualAddedToast);
  }

  function upd(patch: Partial<typeof settings>): void {
    dispatch({ type: 'updateSettings', patch });
  }

  async function refreshIndex(): Promise<void> {
    setIdxBusy(true);
    setIdxMsg('');
    try {
      const res = await updateItemsIndex();
      setCatalog(res.index);
      setIdxMsg(t.settings.indexUpdated(res.added, res.total));
    } catch (e) {
      setIdxMsg(t.settings.indexFail(String(e)));
    } finally {
      setIdxBusy(false);
    }
  }

  async function openDataFolder(): Promise<void> {
    try {
      await invoke('config_open_folder');
    } catch (e) {
      toast(t.settings.configFail(String(e)));
    }
  }

  async function saveConfig(): Promise<void> {
    try {
      const path = await invoke<string | null>('config_save_dialog', { lang: getLang() });
      if (!path) return;
      await invoke('config_save_file', { path, content: JSON.stringify(state, null, 2) });
      toast(t.settings.configSaved);
    } catch (e) {
      toast(t.settings.configFail(String(e)));
    }
  }

  async function loadConfig(): Promise<void> {
    try {
      const raw = await invoke<string | null>('config_load_dialog', { lang: getLang() });
      if (!raw) return;
      // полная нормализация — как при загрузке состояния
      const parsed = normalizeState(JSON.parse(raw));
      if (!parsed) throw new Error(t.settings.configBadFormat);
      dispatch({ type: 'import', state: parsed });
      toast(t.settings.configLoaded);
    } catch (e) {
      toast(t.settings.configFail(String(e)));
    }
  }

  const taken = useMemo(() => new Set(items.map((i) => i.auctionId).filter(Boolean)), [items]);

  // переход из сайдбара «Поддержать разработчика»: открыть «О приложении»
  // и проскроллить к блоку поддержки с короткой подсветкой
  useEffect(() => {
    if (!focusSupport) return;
    setTab('about');
    setSearch('');
    window.setTimeout(() => {
      supportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      supportRef.current?.classList.add('flash');
      window.setTimeout(() => supportRef.current?.classList.remove('flash'), 1800);
    }, 140);
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSupport]);

  /** перейти к блоку добавления предмета: вкладка «Товары», подсветка всего блока, фокус в поиск каталога */
  function focusAddZone(): void {
    setTab('items');
    setSearch('');
    setAddMode('catalog');
    window.setTimeout(() => {
      const el = itemsCardRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('flash');
      window.setTimeout(() => el.classList.remove('flash'), 1800);
      el.querySelector<HTMLInputElement>('.picker-input')?.focus({ preventScroll: true });
    }, 160);
  }

  // переход «Добавить предмет» с других экранов (Склад, Скупка, онбординг, палитра)
  useEffect(() => {
    if (!focusAddItem) return;
    focusAddZone();
    onFocused?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusAddItem]);

  return (
    <div className="page">
      <ConfirmModal
        open={resetOpen}
        title={t.settings.resetTitle}
        message={t.settings.resetText}
        confirmLabel={t.settings.resetConfirm}
        cancelLabel={t.common.cancel}
        onConfirm={() => {
          void backupNow(state);
          dispatch({ type: 'reset' });
          setResetOpen(false);
          flash(t.settings.resetToast);
        }}
        onCancel={() => setResetOpen(false)}
      />

      <ItemsManagerModal
        open={positionsOpen}
        onClose={() => setPositionsOpen(false)}
        onAddItem={() => {
          setPositionsOpen(false);
          window.setTimeout(focusAddZone, 220);
        }}
      />

      <div className="card settings-nav">
        <div className="seg settings-tabs">
          {tabs.map((x) => (
            <button
              key={x.id}
              className={`btn seg-btn ${tab === x.id && !needle ? 'active' : ''}`}
              onClick={() => {
                setTab(x.id);
                setSearch('');
              }}
            >
              <Icon name={x.icon} size={14} /> {x.title}
            </button>
          ))}
        </div>
        <input
          className="in settings-search"
          placeholder={t.settings.searchPh}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {!anyShown && <div className="card empty">{t.settings.nothingFound}</div>}

      <div className="settings-grid">
        {show('items') && (
          <div ref={itemsCardRef} className="card wide items-card" data-kw="items">
            <div className="card-head">
              <div className="card-title">
                {t.settings.trackingTitle}{' '}
                <span className="muted">
                  {t.settings.withId(
                    items.filter((i) => i.auctionId).length,
                    items.length,
                    '',
                  )}
                </span>
              </div>
              <div className="head-controls">
                <Tooltip title={t.settings.refreshCatalog} text={t.settings.tipRefreshCatalog}>
                  <button className={`btn ${idxBusy ? 'busy' : ''}`} disabled={idxBusy} onClick={() => void refreshIndex()}>
                    <Icon name="refresh" size={15} /> {idxBusy ? t.settings.refreshing : t.settings.refreshCatalog}
                  </button>
                </Tooltip>
                <Tooltip title={t.settings.allItems(items.length)} text={t.settings.tipAllItems}>
                  <button className="btn" onClick={() => setPositionsOpen(true)}>
                    <Icon name="warehouse" size={15} /> {t.settings.allItems(items.length)}
                  </button>
                </Tooltip>
              </div>
            </div>

            <div className="add-panel ray">
              <div className="add-panel-head">
                <div className="add-panel-title">
                  <span className="add-panel-ico">
                    <Icon name="plus" size={15} />
                  </span>
                  {t.settings.addPanelTitle}
                  {catalog && (
                    <span className="add-option-count">
                      {t.settings.catalogCount}: {catalog.items.length}
                    </span>
                  )}
                </div>
                <div className="seg add-mode-seg">
                  <button
                    className={`btn seg-btn ${addMode === 'catalog' ? 'active' : ''}`}
                    onClick={() => setAddMode('catalog')}
                  >
                    <Icon name="search" size={14} /> {t.settings.addCatalogTitle}
                  </button>
                  <button
                    className={`btn seg-btn ${addMode === 'manual' ? 'active' : ''}`}
                    onClick={() => setAddMode('manual')}
                  >
                    <Icon name="edit" size={14} /> {t.settings.addManualTitle}
                  </button>
                </div>
              </div>

              <div className="add-panel-body" key={addMode}>
                {addMode === 'catalog' ? (
                  <div className="add-mode">
                    <ItemPicker
                      taken={taken}
                      onPick={(entry) => {
                        if (taken.has(entry.i)) {
                          toast(t.buy.alreadyExists(entry.n));
                          return;
                        }
                        dispatch({
                          type: 'addItemWith',
                          item: makeItem(
                            { name: entry.n, category: entry.c, auctionId: entry.i },
                            1,
                          ),
                        });
                        toast(t.settings.addedToast(entry.n));
                      }}
                    />
                    <div className="add-mode-hint">
                      <Icon name="search" size={13} />
                      <span>{t.settings.catalogHint}</span>
                    </div>
                  </div>
                ) : (
                  <div className="add-mode">
                    <div className="add-manual-grid">
                      <label className="add-field">
                        <span>{t.settings.itemNameLabel}</span>
                        <input
                          className="in"
                          placeholder={t.settings.itemNamePh}
                          value={manualName}
                          onChange={(e) => setManualName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addManual();
                            }
                          }}
                        />
                      </label>
                      <label className="add-field">
                        <span>{t.settings.itemIdLabel}</span>
                        <input
                          className="in mono"
                          placeholder={t.settings.itemIdPh}
                          value={manualId}
                          onChange={(e) => setManualId(e.target.value.trim())}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addManual();
                            }
                          }}
                        />
                      </label>
                      <button
                        className="btn btn-accent add-manual-btn"
                        disabled={!manualName && !manualId}
                        onClick={addManual}
                      >
                        <Icon name="plus" size={15} /> {t.settings.addItem}
                      </button>
                    </div>
                    <div className="add-mode-hint">
                      <Icon name="edit" size={13} />
                      <span>{t.settings.manualHint}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {idxMsg && <div className="hint" style={{ marginTop: 10 }}>{idxMsg}</div>}
          </div>
        )}

        {show('app') && (
          <div className="card wide">
            <div className="card-title">{t.settings.appTitle}</div>
            <div className="hint muted" style={{ marginBottom: 6 }}>{t.settings.appHint}</div>
            <div className="app-settings">
              {(
                [
                  ['trayOnClose', t.settings.trayTitle, t.settings.trayHint],
                  ['autoBackup', t.settings.autoBackupTitle, t.settings.autoBackupHint],
                  ['showBadges', t.settings.showBadgesTitle, t.settings.showBadgesHint],
                  ['smoothMotion', t.settings.smoothMotionTitle, t.settings.smoothMotionHint],
                  ['hideSupportSidebar', t.settings.hideSupportSidebar, t.settings.hideSupportSidebarHint],
                ] as const
              ).map(([key, label, hint]) => (
                <div className="tray-row app-row" key={key}>
                  <div className="app-row-text">
                    <span>{label}</span>
                    <div className="hint muted">{hint}</div>
                  </div>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={Boolean(settings[key])}
                      onChange={(e) => upd({ [key]: e.target.checked } as Partial<Settings>)}
                    />
                    <span className="switch-slider" />
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {show('look') && (
          <>
            <div className="card look-card">
              <div className="card-title">{t.settings.lookTitle}</div>
              <div className="fld row">
                <span>{t.settings.currency}</span>
                <Select
                  value={settings.currency}
                  options={['₽', '$', '€', '₴', '₸', '—'].map((c) => ({
                    value: c,
                    label: c === '—' ? t.settings.noSign : c,
                  }))}
                  onChange={(v) => upd({ currency: v })}
                />
              </div>
              <div className="fld row">
                <span>{t.settings.theme}</span>
                <Select
                  value={settings.theme}
                  options={[
                    { value: 'dark', label: t.settings.themeDark },
                    { value: 'darkNew', label: t.settings.themeDarkNew },
                    { value: 'emission', label: t.settings.themeEmission },
                    { value: 'emissionNew', label: t.settings.themeEmissionNew },
                    { value: 'snow', label: t.settings.themeSnow },
                    { value: 'snowNew', label: t.settings.themeSnowNew },
                    { value: 'light', label: t.settings.themeLight },
                    { value: 'lightNew', label: t.settings.themeLightNew },
                  ]}
                  onChange={(v) => upd({ theme: v as typeof settings.theme })}
                />
              </div>
            </div>
            <div className="card look-card">
              <div className="card-title">{t.settings.accent}</div>
              <div className="accent-previews">
                {(
                  [
                    'amber',
                    'amberNew',
                    'green',
                    'greenNew',
                    'cyan',
                    'cyanNew',
                    'red',
                    'redNew',
                    'pink',
                    'pinkNew',
                  ] as const
                ).map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`accent-preview ap-${a} ${settings.accent === a ? 'active' : ''}`}
                    onClick={() => upd({ accent: a })}
                    aria-pressed={settings.accent === a}
                    title={t.settings[ACCENT_NAMES[a]]}
                  >
                    <span className="ap-preview">
                      <span className="ap-btn">ProDazha</span>
                      <span className="ap-dot" />
                    </span>
                    <span className="ap-name">{t.settings[ACCENT_NAMES[a]]}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {show('about') && (
          <>
            <div className="card wide">
              <div className="card-title">{t.settings.aboutTitle}</div>
              <div className="about">
                <div className="about-logo">
                  <LogoTrefoil size={64} />
                </div>
                <div className="about-body">
                  <div className="about-name">
                    ProDazha <span className="chip tone-ok">v{ver}</span>
                  </div>
                  <div className="muted">{t.settings.aboutTagline}</div>
                  <div className="about-grid">
                    <div>
                      <span className="muted">{t.settings.engine}</span> Tauri 2 + React 19
                    </div>
                    <div>
                      <span className="muted">{t.settings.marketData}</span> STALZONE
                    </div>
                    <div>
                      <span className="muted">{t.settings.catalogSource}</span> EXBO-Studio/stalzone-database
                    </div>
                    <div>
                      <span className="muted">{t.settings.storage}</span> {t.settings.storageValue}
                    </div>
                    <div>
                      <span className="muted">GitHub:</span>{' '}
                      <a
                        className="link-accent"
                        href="https://github.com/M1Rodem"
                        onClick={(e) => {
                          e.preventDefault();
                          void openUrl('https://github.com/M1Rodem');
                        }}
                      >
                        M1Rodem
                      </a>
                    </div>
                    <div>
                      <span className="muted">YouTube:</span>{' '}
                      <a
                        className="link-accent"
                        href="https://www.youtube.com/@M1rodem"
                        onClick={(e) => {
                          e.preventDefault();
                          void openUrl('https://www.youtube.com/@M1rodem');
                        }}
                      >
                        @M1rodem
                      </a>
                    </div>
                    <div>
                      <span className="muted">Twitch:</span>{' '}
                      <a
                        className="link-accent"
                        href="https://www.twitch.tv/mirodem"
                        onClick={(e) => {
                          e.preventDefault();
                          void openUrl('https://www.twitch.tv/mirodem');
                        }}
                      >
                        twitch.tv/mirodem
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* поддержать разработчика: карточки сервисов; обводка блока реагирует на мышку (ray) */}
            <div className="card wide support-block ray" ref={supportRef}>
              <div className="support-head">
                <div className="support-heart">
                  <Icon name="heart" size={18} />
                </div>
                <div>
                  <div className="support-title">{t.settings.supportAuthor}</div>
                  <div className="hint muted">{t.settings.supportText}</div>
                </div>
              </div>
              <div className="support-cards">
                {SUPPORT_LINKS.map((l) => (
                  <button
                    key={l.id}
                    className={`support-card sc-${l.id}`}
                    onClick={() => void openUrl(l.url)}
                    title={t.settings.supportOpenIn}
                  >
                    <span className="support-card-icon">
                      <SupportBrandIcon id={l.id} />
                    </span>
                    <span className="support-card-body">
                      <b className="support-card-name">{l.label}</b>
                      <span className="support-card-note">
                        {l.id === 'boosty' ? t.settings.supportBoostyNote : t.settings.supportCloudtipsNote}
                      </span>
                    </span>
                    <span className="support-card-go">
                      <Icon name="external" size={14} />
                    </span>
                  </button>
                ))}
                <button
                  className="support-card sc-github"
                  onClick={() => void openUrl('https://github.com/M1Rodem/ProDazha')}
                  title={t.settings.supportOpenIn}
                >
                  <span className="support-card-icon">
                    <GitHubLogo size={26} />
                  </span>
                  <span className="support-card-body">
                    <b className="support-card-name">GitHub</b>
                    <span className="support-card-note">{t.settings.supportLinkGitHub}</span>
                  </span>
                  <span className="support-card-go">
                    <Icon name="external" size={14} />
                  </span>
                </button>
              </div>
            </div>

            <div className="wide">
              <UpdaterCard />
            </div>
          </>
        )}

        {show('data') && (
          <>
            <div className="card wide">
              <div className="card-head">
                <div className="card-title">{t.settings.dataTitle}</div>
                <div className="hint muted">
                  {t.settings.dataHint(items.length, items.filter((i) => i.auctionId).length, deals.length)}
                </div>
              </div>

              <div className="data-actions">
                <button type="button" className="data-action ray" onClick={() => void saveConfig()}>
                  <span className="data-action-ico">
                    <Icon name="save" size={17} />
                  </span>
                  <span className="data-action-body">
                    <b>{t.settings.saveConfig}</b>
                    <span className="hint muted">{t.settings.tipSaveConfig}</span>
                  </span>
                </button>
                <button type="button" className="data-action ray" onClick={() => void loadConfig()}>
                  <span className="data-action-ico">
                    <Icon name="open" size={17} />
                  </span>
                  <span className="data-action-body">
                    <b>{t.settings.loadConfig}</b>
                    <span className="hint muted">{t.settings.tipLoadConfig}</span>
                  </span>
                </button>
                <button type="button" className="data-action ray" onClick={() => void openDataFolder()}>
                  <span className="data-action-ico">
                    <Icon name="folder" size={17} />
                  </span>
                  <span className="data-action-body">
                    <b>{t.settings.openDataPath}</b>
                    <span className="hint muted">{t.settings.tipOpenData}</span>
                  </span>
                </button>
              </div>
            </div>

            {/* автобэкапы: список, восстановление, ручное создание */}
            <div className="card wide bk-card ray">
              <div className="bk-head">
                <div className="bk-head-text">
                  <span className="bk-title">{t.settings.backupsTitle}</span>
                  <span className="hint muted">{t.settings.backupsLimit}</span>
                </div>
                <div className="bk-head-actions">
                  <Tooltip title={t.settings.backupsCreate} text={t.settings.tipCreateBackup}>
                    <button className="btn" onClick={() => void createBackup()}>
                      <Icon name="save" size={14} /> {t.settings.backupsCreate}
                    </button>
                  </Tooltip>
                  <Tooltip title={t.settings.openBackups} text={t.settings.tipOpenBackups}>
                    <button className="btn" onClick={() => void invoke('backups_open_folder')}>
                      <Icon name="folder" size={14} /> {t.settings.openBackups}
                    </button>
                  </Tooltip>
                </div>
              </div>
              {backups.length === 0 ? (
                <div className="bk-empty">{t.settings.backupsEmpty}</div>
              ) : (
                <div className="bk-list">
                  {backups.map((b) => (
                    <div className="bk-row" key={b.file}>
                      <span className="bk-ico">
                        <Icon name="save" size={15} />
                      </span>
                      <div className="bk-meta">
                        <b className="mono">{b.created}</b>
                        <span className="muted">
                          {t.settings.backupsMeta(b.deals, b.items, Math.max(1, Math.round(b.bytes / 1024)))}
                        </span>
                      </div>
                      <div className="bk-actions">
                        <button className="btn bk-restore" onClick={() => setRestoreFile(b.file)}>
                          {t.settings.backupsRestoreBtn}
                        </button>
                        <button
                          className="icon-btn danger"
                          title={t.settings.backupsDeleteBtn}
                          aria-label={t.settings.backupsDeleteBtn}
                          onClick={() => void deleteBackup(b.file)}
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* опасная зона: полный сброс отдельно от обычных действий с данными */}
            <div className="card danger-zone wide">
              <div className="card-title danger-title">
                <Icon name="trash" size={16} /> {t.settings.dangerTitle}
              </div>
              <div className="danger-body">
                <span className="hint muted">{t.settings.dangerText}</span>
                <button type="button" className="btn btn-danger" onClick={() => setResetOpen(true)}>
                  <Icon name="trash" size={15} /> {t.settings.reset}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={restoreFile !== null}
        title={t.settings.backupsRestoreBtn}
        message={t.settings.backupsRestoreAsk}
        confirmLabel={t.settings.backupsRestoreBtn}
        cancelLabel={t.common.cancel}
        onConfirm={() => void doRestore()}
        onCancel={() => setRestoreFile(null)}
      />
    </div>
  );
}
