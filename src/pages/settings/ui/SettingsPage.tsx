import { useEffect, useState, type ReactElement } from 'react';
import { useApp, normalizeState } from '@/entities/app-state';
import { useI18n, type Dictionary } from '@/shared/i18n';
import { STATE_KEY } from '@/shared/lib/storage-keys';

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
import { appVersion } from '@/shared/lib/version';
import { toast } from '@/shared/lib/toast';
import { invoke } from '@tauri-apps/api/core';
import { Icon } from '@/shared/ui/Icon';
import { LogoTrefoil } from '@/shared/ui/LogoTrefoil';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import Select from '@/shared/ui/Select';
import ItemPicker from '@/features/items-manager/ui/ItemPicker';
import ItemsManagerModal from '@/features/items-manager/ui/ItemsManagerModal';
import UpdaterCard from '@/features/updater/ui/UpdaterCard';
import { openUrl } from '@tauri-apps/plugin-opener';
import './settings.css';

const ACCENT_NAMES: Record<Settings['accent'], keyof Dictionary['settings']> = {
  amber: 'accentAmber',
  green: 'accentGreen',
  cyan: 'accentCyan',
  red: 'accentRed',
  pink: 'accentPink',
};

export default function SettingsPage(): ReactElement {
  const { state, dispatch, catalog, setCatalog } = useApp();
  const { t } = useI18n();
  const { settings, items, deals } = state;
  const [idxBusy, setIdxBusy] = useState(false);
  const [idxMsg, setIdxMsg] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [ver, setVer] = useState('');
  const [positionsOpen, setPositionsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [restoreFile, setRestoreFile] = useState<string | null>(null);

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
    if (!restoreFile) return;
    try {
      const json = await invoke<string>('backups_restore', { file: restoreFile });
      localStorage.setItem(STATE_KEY, json);
      toast(t.settings.restoreOk);
      window.setTimeout(() => window.location.reload(), 400);
    } catch (e) {
      toast(t.settings.restoreFail(String(e)));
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

  const lastBackup = backups[0] ?? null;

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
      const path = await invoke<string | null>('config_save_dialog');
      if (!path) return;
      await invoke('config_save_file', { path, content: JSON.stringify(state, null, 2) });
      toast(t.settings.configSaved);
    } catch (e) {
      toast(t.settings.configFail(String(e)));
    }
  }

  async function loadConfig(): Promise<void> {
    try {
      const raw = await invoke<string | null>('config_load_dialog');
      if (!raw) return;
      // полная нормализация — как при загрузке состояния (№15 аудита)
      const parsed = normalizeState(JSON.parse(raw));
      if (!parsed) throw new Error('битый формат');
      dispatch({ type: 'import', state: parsed });
      toast(t.settings.configLoaded);
    } catch (e) {
      toast(t.settings.configFail(String(e)));
    }
  }

  const taken = new Set(items.map((i) => i.auctionId).filter(Boolean));

  return (
    <div className="page">
      <ConfirmModal
        open={resetOpen}
        title={t.settings.resetTitle}
          message={t.settings.resetText}
          confirmLabel={t.settings.resetConfirm}
          cancelLabel={t.common.cancel}
          onConfirm={() => {
            dispatch({ type: 'reset' });
            setResetOpen(false);
            flash(t.settings.resetToast);
          }}
          onCancel={() => setResetOpen(false)}
        />

      <ItemsManagerModal open={positionsOpen} onClose={() => setPositionsOpen(false)} />

      <div className="settings-grid">
        <div className="card wide">
          <div className="card-head">
            <div className="card-title">
              {t.settings.trackingTitle}{' '}
              <span className="muted">
                {t.settings.withId(
                  items.filter((i) => i.auctionId).length,
                  items.length,
                  catalog ? ` · ${t.nav.auction}: ${catalog.items.length}` : '',
                )}
              </span>
            </div>
            <div className="head-controls">
              <button className={`btn ${idxBusy ? 'busy' : ''}`} disabled={idxBusy} onClick={() => void refreshIndex()}>
                <Icon name="refresh" size={15} /> {idxBusy ? t.settings.refreshing : t.settings.refreshCatalog}
              </button>
              <button className="btn" onClick={() => setPositionsOpen(true)}>
                <Icon name="warehouse" size={15} /> {t.settings.allItems(items.length)}
              </button>
            </div>
          </div>

          <div className="track-sections">
            <div className="track-sec">
              <div className="track-sec-title">
                <Icon name="search" size={14} /> {t.settings.catalogSection}
              </div>
              <ItemPicker
                taken={taken}
                onPick={(entry) => {
                  if (taken.has(entry.i)) return;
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
              <em className="hint">{t.settings.catalogHint}</em>
            </div>

            <div className="track-divider" />

            <div className="track-sec">
              <div className="track-sec-title">
                <Icon name="plus" size={14} /> {t.settings.manualSection}
              </div>
              <div className="manual-col">
                <input
                  className="in"
                  placeholder={t.settings.itemNamePh}
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
                <input
                  className="in mono"
                  placeholder={t.settings.itemIdPh}
                  value={manualId}
                  onChange={(e) => setManualId(e.target.value.trim())}
                />
                <button
                  className="btn btn-accent"
                  disabled={!manualName && !manualId}
                  onClick={() => {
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
                  }}
                >
                  <Icon name="plus" size={15} /> {t.settings.addItem}
                </button>
              </div>
              <em className="hint">{t.settings.manualHint}</em>
            </div>
          </div>

          {idxMsg && <div className="hint" style={{ marginTop: 10 }}>{idxMsg}</div>}
        </div>

        <div className="card wide">
          <div className="card-title">{t.settings.lookTitle}</div>
          <div className="fld row">
            <span>{t.settings.currency}</span>
            <Select
              value={settings.currency}
              options={['₽', 'k', '$', '€', '₴', '₸', '—'].map((c) => ({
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
                { value: 'emission', label: t.settings.themeEmission },
                { value: 'snow', label: t.settings.themeSnow },
                { value: 'light', label: t.settings.themeLight },
              ]}
              onChange={(v) => upd({ theme: v as typeof settings.theme })}
            />
          </div>
          <div className="fld row">
            <span>{t.settings.accent}</span>
            <div className="swatches">
              {(['amber', 'green', 'cyan', 'red', 'pink'] as const).map((a) => (
                <button
                  key={a}
                  className={`swatch sw-${a} ${settings.accent === a ? 'active' : ''}`}
                  data-name={t.settings[ACCENT_NAMES[a]]}
                  onClick={() => upd({ accent: a })}
                />
              ))}
            </div>
          </div>
        </div>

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
              </div>
            </div>
          </div>

          <UpdaterCard />
        </div>

        <div className="card wide">
          <div className="card-title">{t.settings.dataTitle}</div>
          <div className="data-btns">
            <button className="btn" onClick={() => void saveConfig()}>
              <Icon name="save" size={15} /> {t.settings.saveConfig}
            </button>
            <button className="btn" onClick={() => void openDataFolder()}>
              <Icon name="folder" size={15} /> {t.settings.openDataPath}
            </button>
            <button className="btn" onClick={() => void loadConfig()}>
              <Icon name="open" size={15} /> {t.settings.loadConfig}
            </button>
            <button className="btn btn-danger-ghost" onClick={() => setResetOpen(true)}>
              <Icon name="trash" size={15} /> {t.settings.reset}
            </button>
          </div>
          <div className="hint muted" style={{ marginTop: 8 }}>
            {t.settings.dataHint(items.length, items.filter((i) => i.auctionId).length, deals.length)}
          </div>

          {/* ползунок: сворачивание в трей при закрытии */}
          <div className="tray-row">
            <span>{t.settings.trayTitle}</span>
            <label className="switch">
              <input
                type="checkbox"
                checked={settings.trayOnClose}
                onChange={(e) =>
                  dispatch({ type: 'updateSettings', patch: { trayOnClose: e.target.checked } })
                }
              />
              <span className="switch-slider" />
            </label>
          </div>

          {/* автобэкапы: список, восстановление, ручное создание */}
          <div className="bk-block">
            <div className="bk-head">
              <span className="bk-title">{t.settings.backupsTitle}</span>
              <button className="btn" onClick={() => void createBackup()}>
                <Icon name="save" size={14} /> {t.settings.backupsCreate}
              </button>
            </div>
            {lastBackup && <div className="hint muted">{t.settings.backupsLast(lastBackup.created)}</div>}
            {backups.length === 0 ? (
              <div className="hint muted">{t.settings.backupsEmpty}</div>
            ) : (
              <div className="bk-list">
                {backups.map((b) => (
                  <div className="bk-row" key={b.file}>
                    <div className="bk-meta">
                      <b className="mono">{b.created}</b>
                      <span className="muted">
                        {b.deals} / {b.items} · {Math.max(1, Math.round(b.bytes / 1024))} KB
                      </span>
                    </div>
                    <div className="bk-actions">
                      <button className="btn" onClick={() => setRestoreFile(b.file)}>
                        {t.settings.backupsRestoreBtn}
                      </button>
                      <button
                        className="icon-btn danger"
                        title={t.settings.backupsDeleteBtn}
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
      </div>
    </div>
  );
}
