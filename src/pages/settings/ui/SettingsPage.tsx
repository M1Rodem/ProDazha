import { useEffect, useState, type ReactElement } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { useApp } from '@/app/providers/StateProvider';
import { useI18n } from '@/shared/i18n';
import { loadItemsIndex, updateItemsIndex } from '@/entities/item/api/itemsIndex';
import { clampNum, uid } from '@/shared/lib/format';
import { toast } from '@/shared/lib/toast';
import { invoke } from '@tauri-apps/api/core';
import { Icon } from '@/shared/ui/Icon';
import { LogoTrefoil } from '@/shared/ui/LogoTrefoil';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import ItemPicker from '@/features/items-manager/ui/ItemPicker';
import ItemsManagerModal from '@/features/items-manager/ui/ItemsManagerModal';
import UpdaterCard from '@/features/updater/ui/UpdaterCard';
import { openUrl } from '@tauri-apps/plugin-opener';
import './settings.css';

const ACCENT_NAMES: Record<string, string> = {
  amber: 'accentAmber',
  green: 'accentGreen',
  cyan: 'accentCyan',
  red: 'accentRed',
  pink: 'accentPink',
} as const;

export default function SettingsPage(): ReactElement {
  const { state, dispatch, catalog, setCatalog } = useApp();
  const { t } = useI18n();
  const { settings, items, deals } = state;
  const [idxBusy, setIdxBusy] = useState(false);
  const [idxMsg, setIdxMsg] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [positionsOpen, setPositionsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => setAppVersion(''));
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
      const parsed = JSON.parse(raw) as typeof state;
      if (!Array.isArray(parsed.items) || !parsed.settings) throw new Error('битый формат');
      dispatch({ type: 'import', state: parsed });
      toast(t.settings.configLoaded);
    } catch (e) {
      toast(t.settings.configFail(String(e)));
    }
  }

  const taken = new Set(items.map((i) => i.auctionId).filter(Boolean));

  return (
    <div className="page">
      {resetOpen && (
        <ConfirmModal
          open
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
      )}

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
              <button className="btn" disabled={idxBusy} onClick={() => void refreshIndex()}>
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
                    item: {
                      id: uid(),
                      name: entry.n,
                      category: entry.c,
                      auctionId: entry.i,
                      buy: 0,
                      sell: 0,
                      stock: 0,
                      lotSize: 1,
                      active: true,
                      iconData: null,
                    },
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
                      item: {
                        id: uid(),
                        name,
                        category,
                        auctionId: manualId,
                        buy: 0,
                        sell: 0,
                        stock: 0,
                        lotSize: 1,
                        active: true,
                        iconData: null,
                      },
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

        <div className="card trade-card">
          <div className="card-title">{t.settings.tradeTitle}</div>
          <label className="fld">
            <span>{t.settings.commission}</span>
            <input
              className="in mono"
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={Math.round(settings.commission * 1000) / 10 || ''}
              onChange={(e) => upd({ commission: clampNum(Number(e.target.value) / 100, 0, 0.5) })}
            />
          </label>
          <label className="fld">
            <span>{t.settings.currency}</span>
            <select
              className="in"
              value={settings.currency}
              onChange={(e) => upd({ currency: e.target.value })}
            >
              {['₽', 'k', '$', '€', '₴', '₸', '—'].map((c) => (
                <option key={c} value={c}>
                  {c === '—' ? t.settings.noSign : c}
                </option>
              ))}
            </select>
          </label>
          <label className="fld">
            <span>{t.settings.startCapital}</span>
            <input
              className="in mono"
              type="number"
              value={settings.startCapital === 0 ? '' : settings.startCapital}
              onChange={(e) => upd({ startCapital: Math.max(0, Number(e.target.value) || 0) })}
            />
          </label>
        </div>

        <div className="card">
          <div className="card-title">{t.settings.lookTitle}</div>
          <label className="fld row">
            <span>{t.settings.theme}</span>
            <select
              className="in"
              value={settings.theme}
              onChange={(e) => upd({ theme: e.target.value as typeof settings.theme })}
            >
              <option value="dark">{t.settings.themeDark}</option>
              <option value="emission">{t.settings.themeEmission}</option>
              <option value="snow">{t.settings.themeSnow}</option>
              <option value="light">{t.settings.themeLight}</option>
            </select>
          </label>
          <div className="fld row">
            <span>{t.settings.accent}</span>
            <div className="swatches">
              {(['amber', 'green', 'cyan', 'red', 'pink'] as const).map((a) => (
                <button
                  key={a}
                  className={`swatch sw-${a} ${settings.accent === a ? 'active' : ''}`}
                  data-name={t.settings[ACCENT_NAMES[a] as keyof typeof t.settings] as string}
                  onClick={() => upd({ accent: a })}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="card wide">
          <div className="card-title">{t.settings.aboutTitle}</div>
          <button
            className="btn"
            style={{ marginBottom: 10 }}
            onClick={() => window.dispatchEvent(new Event('open-onboarding'))}
          >
            <Icon name="book" size={15} /> {t.onboarding.reopen}
          </button>
          <div className="about">
            <div className="about-logo">
              <LogoTrefoil size={64} />
            </div>
            <div className="about-body">
              <div className="about-name">
                ProDazha <span className="chip tone-ok">v{appVersion}</span>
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
        </div>
      </div>
    </div>
  );
}
