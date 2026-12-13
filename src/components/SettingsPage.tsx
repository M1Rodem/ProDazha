import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { useApp } from '../state';
import { loadItemsIndex, updateItemsIndex } from '../lib/api';
import { fileToIconData } from '../lib/icon';
import { invoke } from '@tauri-apps/api/core';
import { clampNum, money, uid } from '../lib/format';
import { writeText, readText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from './Icon';
import { LogoTrefoil } from './LogoTrefoil';
import ItemPicker from './ItemPicker';
import ItemImg from './ItemImg';
import ConfirmModal from './ConfirmModal';
import { openUrl } from '@tauri-apps/plugin-opener';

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
  const [appVersion, setAppVersion] = useState('0.3.1');
  const [positionsOpen, setPositionsOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [updBusy, setUpdBusy] = useState(false);
  const [updStage, setUpdStage] = useState<'' | 'download' | 'install'>('');
  const [updResult, setUpdResult] = useState<'' | 'uptodate' | 'available'>('');
  const [updInfo, setUpdInfo] = useState<{ latest: string; notes: string; download_url: string } | null>(null);
  const [updError, setUpdError] = useState('');

  const iconInputRef = useRef<HTMLInputElement>(null);
  const iconTarget = useRef<string | null>(null);

  function pickIcon(id: string): void {
    iconTarget.current = id;
    iconInputRef.current?.click();
  }

  async function onIconFile(e: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = e.target.files?.[0];
    const id = iconTarget.current;
    e.target.value = '';
    if (!file || !id) return;
    try {
      const data = await fileToIconData(file);
      dispatch({ type: 'updateItem', id, patch: { iconData: data } });
      flash('✓ Иконка обновлена');
    } catch (err) {
      flash(`Ошибка: ${String(err)}`);
    }
  }

  async function checkUpdate(tokenOverride?: string): Promise<void> {
    setUpdBusy(true);
    setUpdError('');
    setUpdResult('');
    const token = tokenOverride ?? '';
    try {
      const res = await invoke<{
        latest: string;
        update_available: boolean;
        notes: string;
        download_url: string | null;
      }>('updater_check', { currentVersion: appVersion, token });
      if (res.update_available && res.download_url) {
        setUpdInfo({ latest: res.latest, notes: res.notes, download_url: res.download_url });
        setUpdResult('available');
      } else if (res.update_available && !res.download_url) {
        setUpdError(`Релиз v${res.latest} есть, но файл установщика не найден в релизе.`);
      } else {
        setUpdResult('uptodate');
      }
    } catch (e) {
      setUpdError(String(e));
    } finally {
      setUpdBusy(false);
    }
  }

  // служебная инъекция удалена — апдейтер работает без токена (репозиторий публичный)

  async function installUpdate(): Promise<void> {
    if (!updInfo?.download_url) return;
    setUpdError('');
    setUpdStage('download');
    try {
      await invoke('updater_install', { url: updInfo.download_url, token: '' });
      // установщик запущен: окно сейчас закроется и перезапустится — состояние не сбрасываем
      setUpdStage('install');
    } catch (e) {
      setUpdStage('');
      setUpdError(String(e));
    }
  }

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => setAppVersion('0.3.1'));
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
          message="Прайс, журнал операций и отслеживание аукциона будут удалены, настройки вернутся к стандартным. Это действие нельзя отменить."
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

      {positionsOpen && (        <div className="modal-overlay" onClick={() => setPositionsOpen(false)}>
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <input
              ref={iconInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => void onIconFile(e)}
            />
            <div className="card-head">
              <div className="card-title">
                Все предметы{' '}
                <span className="muted">
                  · {items.length} · активных {items.filter((i) => i.active).length} · с ID{' '}
                  {items.filter((i) => i.auctionId).length}
                </span>
              </div>
              <button className="icon-btn" title="Закрыть" onClick={() => setPositionsOpen(false)}>
                ✕
              </button>
            </div>
            <div className="modal-list">
              {items.map((it) => (
                <div className={`modal-row ${it.active ? '' : 'row-off'}`} key={it.id}>
                  <input
                    type="checkbox"
                    className="act-check"
                    checked={it.active}
                    title="Активен — предмет виден на Складе, Скупке, Продаже, Аукционе и в объявлениях"
                    onChange={() =>
                      dispatch({ type: 'updateItem', id: it.id, patch: { active: !it.active } })
                    }
                  />
                  <div className="modal-icon">
                    <ItemImg
                      auctionId={it.auctionId}
                      category={it.category}
                      name={it.name}
                      size={44}
                      iconData={it.iconData}
                    />
                    <div className="modal-icon-btns">
                      <button
                        className="icon-btn"
                        title="Загрузить свою иконку (PNG)"
                        onClick={() => pickIcon(it.id)}
                      >
                        <Icon name="image" size={14} />
                      </button>
                      {it.iconData && (
                        <button
                          className="icon-btn"
                          title="Убрать свою иконку"
                          onClick={() =>
                            dispatch({ type: 'updateItem', id: it.id, patch: { iconData: null } })
                          }
                        >
                          <Icon name="imageOff" size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="modal-fields">
                    <input
                      className="in name-in"
                      value={it.name}
                      onChange={(e) =>
                        dispatch({ type: 'updateItem', id: it.id, patch: { name: e.target.value } })
                      }
                    />
                    <input
                      className="in mono id-in"
                      placeholder="ID аукциона — нет, если цены вручную"
                      value={it.auctionId}
                      onChange={(e) =>
                        dispatch({
                          type: 'updateItem',
                          id: it.id,
                          patch: { auctionId: e.target.value.trim() },
                        })
                      }
                    />
                  </div>
                  <div className="modal-meta mono">
                    <div>
                      склад <b>{it.stock}</b> шт
                    </div>
                    <div className="muted">закуп {money(it.buy)}</div>
                    <div className="muted">прод {money(it.sell)}</div>
                  </div>
                  <button
                    className="icon-btn"
                    title="Удалить предмет"
                    onClick={() => dispatch({ type: 'removeItem', id: it.id })}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              ))}
              {items.length === 0 && <div className="empty">Предметов нет.</div>}
            </div>
            <div className="btn-row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
              <button className="btn btn-accent" onClick={() => setPositionsOpen(false)}>
                Готово
              </button>
            </div>
          </div>
        </div>
      )}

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

          <div className="updater">
            <div className="updater-head">
              <div className="card-title" style={{ marginBottom: 0 }}>Обновления</div>
              <button className="btn" disabled={updBusy || updStage !== ''} onClick={() => void checkUpdate()}>
                <Icon name="refresh" size={15} /> {updBusy ? 'Проверяю…' : 'Проверить обновления'}
              </button>
            </div>

            {updResult === 'uptodate' && (
              <div className="note ok-note">У тебя последняя версия — v{appVersion} ✓</div>
            )}
            {updResult === 'available' && updInfo && (
              <div className="note ok-note upd-available">
                <div>
                  Доступна новая версия: <b>v{updInfo.latest}</b> (сейчас v{appVersion})
                </div>
                <button
                  className="btn btn-accent"
                  disabled={updStage !== ''}
                  onClick={() => void installUpdate()}
                >
                  {updStage === 'download'
                    ? 'Скачиваю…'
                    : updStage === 'install'
                      ? 'Устанавливаю…'
                      : 'Установить обновление'}
                </button>
              </div>
            )}
            {updError && <div className="note bad-note">{updError}</div>}
            {updStage === 'download' && (
              <div className="note ok-note">Скачиваю обновление — не закрывайте окно…</div>
            )}
            {updStage === 'install' && (
              <div className="note ok-note">
                Обновление устанавливается — приложение сейчас закроется и запустится само
                (несколько секунд). Все данные сохранятся.
              </div>
            )}

            {updResult === 'available' && updInfo?.notes && (
              <pre className="ad-text upd-notes">{updInfo.notes}</pre>
            )}
          </div>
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
