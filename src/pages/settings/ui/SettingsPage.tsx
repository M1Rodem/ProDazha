import { useEffect, useState, type ReactElement } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { useApp } from '@/app/providers/StateProvider';
import { loadItemsIndex, updateItemsIndex } from '@/entities/item/api/itemsIndex';
import { clampNum, uid } from '@/shared/lib/format';
import { writeText, readText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from '@/shared/ui/Icon';
import { LogoTrefoil } from '@/shared/ui/LogoTrefoil';
import ConfirmModal from '@/shared/ui/ConfirmModal';
import ItemPicker from '@/features/items-manager/ui/ItemPicker';
import ItemsManagerModal from '@/features/items-manager/ui/ItemsManagerModal';
import UpdaterCard from '@/features/updater/ui/UpdaterCard';
import { openUrl } from '@tauri-apps/plugin-opener';
import './settings.css';

const ACCENT_NAMES: Record<string, string> = {
  amber: 'Янтарь',
  green: 'Радиация',
  cyan: 'Артефакт',
  red: 'Кровь',
  pink: 'Изнанка',
};

export default function SettingsPage(): ReactElement {
  const { state, dispatch, catalog, setCatalog } = useApp();
  const { settings, items, deals } = state;
  const [msg, setMsg] = useState('');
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
        .catch((e) => setIdxMsg(`Каталог недоступен: ${e}`));
    }
  }, [catalog, setCatalog]);

  function flash(text: string): void {
    setMsg(text);
    window.setTimeout(() => setMsg(''), 2000);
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
      setIdxMsg(`Обновлено: +${res.added} новых, всего ${res.total}`);
    } catch (e) {
      setIdxMsg(`Ошибка обновления: ${e}`);
    } finally {
      setIdxBusy(false);
    }
  }

  async function backup(): Promise<void> {
    try {
      await writeText(JSON.stringify(state, null, 2));
      flash('Резервная копия в буфере обмена');
    } catch {
      flash('Не удалось записать в буфер');
    }
  }

  async function restore(): Promise<void> {
    try {
      const raw = await readText();
      const parsed = JSON.parse(raw) as typeof state;
      if (!Array.isArray(parsed.items) || !parsed.settings) throw new Error('битый формат');
      dispatch({ type: 'import', state: parsed });
      flash('Данные восстановлены');
    } catch (e) {
      flash(`Ошибка восстановления: ${String(e)}`);
    }
  }

  const taken = new Set(items.map((i) => i.auctionId).filter(Boolean));

  return (
    <div className="page">
      {msg && <div className="note ok-note">{msg}</div>}

      {resetOpen && (
        <ConfirmModal
          open
          title="Сбросить всё?"
          message="Все данные будут удалены: предметы склада, прайс, журнал операций, отслеживание аукциона. Настройки вернутся к стандартным (капитал 0). Это действие нельзя отменить."
          confirmLabel="Сбросить"
          cancelLabel="Отмена"
          onConfirm={() => {
            dispatch({ type: 'reset' });
            setResetOpen(false);
            flash('Сброшено');
          }}
          onCancel={() => setResetOpen(false)}
        />
      )}

      <ItemsManagerModal open={positionsOpen} onClose={() => setPositionsOpen(false)} />

      <div className="settings-grid">
        <div className="card wide">
          <div className="card-head">
            <div className="card-title">
              Отслеживание аукциона{' '}
              <span className="muted">
                · с ID: {items.filter((i) => i.auctionId).length} / {items.length}
                {catalog ? ` · каталог: ${catalog.items.length}` : ''}
              </span>
            </div>
            <div className="head-controls">
              <button className="btn" disabled={idxBusy} onClick={() => void refreshIndex()}>
                <Icon name="refresh" size={15} /> {idxBusy ? 'Обновляю…' : 'Обновить каталог'}
              </button>
              <button className="btn" onClick={() => setPositionsOpen(true)}>
                <Icon name="warehouse" size={15} /> Все предметы ({items.length})
              </button>
            </div>
          </div>

          <div className="track-sections">
            <div className="track-sec">
              <div className="track-sec-title">
                <Icon name="search" size={14} /> Из каталога — найти и добавить с иконкой и ID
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
                  setMsg(`✓ «${entry.n}» добавлен в склад и на аукцион`);
                  window.setTimeout(() => setMsg(''), 2000);
                }}
              />
              <em className="hint">Выбранный предмет появится в Складе и на вкладке Аукцион.</em>
            </div>

            <div className="track-divider" />

            <div className="track-sec">
              <div className="track-sec-title">
                <Icon name="plus" size={14} /> Вручную — ID не обязателен
              </div>
              <div className="manual-col">
                <input
                  className="in"
                  placeholder="Название предмета"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                />
                <input
                  className="in mono"
                  placeholder="ID, если есть (для живых цен)"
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
                    setMsg('✓ Предмет добавлен в склад');
                    window.setTimeout(() => setMsg(''), 2000);
                  }}
                >
                  <Icon name="plus" size={15} /> Добавить предмет
                </button>
              </div>
              <em className="hint">
                Без ID — предмет только в Складе. Впишешь ID позже в «Все предметы» — подключится
                аукцион и иконка.
              </em>
            </div>
          </div>

          {idxMsg && <div className="hint" style={{ marginTop: 10 }}>{idxMsg}</div>}
        </div>

        <div className="card">
          <div className="card-title">Торговля</div>
          <label className="fld row">
            <span>Комиссия аукциона, %</span>
            <input
              className="in mono"
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={Math.round(settings.commission * 1000) / 10}
              onChange={(e) => upd({ commission: clampNum(Number(e.target.value) / 100, 0, 0.5) })}
            />
          </label>
          <label className="fld row">
            <span>Валюта</span>
            <select
              className="in"
              value={settings.currency}
              onChange={(e) => upd({ currency: e.target.value })}
            >
              {['₽', 'k', '$', '€', '₴', '₸', '—'].map((c) => (
                <option key={c} value={c}>
                  {c === '—' ? 'без знака' : c}
                </option>
              ))}
            </select>
          </label>
          <label className="fld row">
            <span>Стартовый капитал</span>
            <input
              className="in mono"
              type="number"
              value={settings.startCapital}
              onChange={(e) => upd({ startCapital: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="card">
          <div className="card-title">Внешний вид</div>
          <label className="fld row">
            <span>Тема</span>
            <select
              className="in"
              value={settings.theme}
              onChange={(e) => upd({ theme: e.target.value as typeof settings.theme })}
            >
              <option value="dark">Тёмная («Зона»)</option>
              <option value="emission">Выброс</option>
              <option value="snow">Снежная буря</option>
              <option value="light">Светлая</option>
            </select>
          </label>
          <div className="fld row">
            <span>Акцент</span>
            <div className="swatches">
              {(['amber', 'green', 'cyan', 'red', 'pink'] as const).map((a) => (
                <button
                  key={a}
                  className={`swatch sw-${a} ${settings.accent === a ? 'active' : ''}`}
                  data-name={ACCENT_NAMES[a]}
                  onClick={() => upd({ accent: a })}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="card wide">
          <div className="card-title">О приложении</div>
          <div className="about">
            <div className="about-logo">
              <LogoTrefoil size={64} />
            </div>
            <div className="about-body">
              <div className="about-name">
                ProDazha <span className="chip tone-ok">v{appVersion}</span>
              </div>
              <div className="muted">Торговый терминал для трейдеров STALZONE</div>
              <div className="about-grid">
                <div>
                  <span className="muted">Движок:</span> Tauri 2 + React 19
                </div>
                <div>
                  <span className="muted">Данные рынка:</span> торговая платформа STALZONE
                </div>
                <div>
                  <span className="muted">Каталог предметов:</span> EXBO-Studio/stalzone-database
                </div>
                <div>
                  <span className="muted">Хранение:</span> локально, на твоём ПК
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
          <div className="card-title">Данные</div>
          <div className="btn-row">
            <button className="btn" onClick={() => void backup()}>
              <Icon name="copy" size={15} /> Копия в буфер
            </button>
            <button className="btn" onClick={() => void restore()}>
              <Icon name="save" size={15} /> Восстановить из буфера
            </button>
            <button className="btn btn-danger-ghost" onClick={() => setResetOpen(true)}>
              <Icon name="trash" size={15} /> Сброс
            </button>
          </div>
          <div className="hint muted" style={{ marginTop: 8 }}>
            Сейчас: {items.length} предметов ({items.filter((i) => i.auctionId).length} с ID),{' '}
            {deals.length} операций. Данные хранятся локально.
          </div>
        </div>
      </div>
    </div>
  );
}
