import { useEffect, useState, type ReactElement } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { Icon } from '@/shared/ui/Icon';
import './updater.css';

type UpdStage = '' | 'download' | 'install';

interface UpdInfo {
  latest: string;
  notes: string;
  download_url: string;
}

/** Карточка обновлений: проверка релизов GitHub, скачивание и авто-установка */
export default function UpdaterCard(): ReactElement {
  const [appVersion, setAppVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<UpdStage>('');
  const [result, setResult] = useState<'' | 'uptodate' | 'available'>('');
  const [info, setInfo] = useState<UpdInfo | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => setAppVersion(''));
  }, []);

  async function checkUpdate(): Promise<void> {
    setBusy(true);
    setError('');
    setResult('');
    try {
      const res = await invoke<{
        latest: string;
        update_available: boolean;
        notes: string;
        download_url: string | null;
      }>('updater_check', { currentVersion: appVersion, token: '' });
      if (res.update_available && res.download_url) {
        setInfo({ latest: res.latest, notes: res.notes, download_url: res.download_url });
        setResult('available');
      } else if (res.update_available && !res.download_url) {
        setError(`Релиз v${res.latest} есть, но файл установщика не найден в релизе.`);
      } else {
        setResult('uptodate');
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function installUpdate(): Promise<void> {
    if (!info?.download_url) return;
    setError('');
    setStage('download');
    try {
      await invoke('updater_install', { url: info.download_url, token: '' });
      // установщик запущен: окно сейчас закроется и перезапустится — состояние не сбрасываем
      setStage('install');
    } catch (e) {
      setStage('');
      setError(String(e));
    }
  }

  return (
    <div className="updater">
      <div className="updater-head">
        <div className="card-title" style={{ marginBottom: 0 }}>Обновления</div>
        <button className="btn" disabled={busy || stage !== ''} onClick={() => void checkUpdate()}>
          <Icon name="refresh" size={15} /> {busy ? 'Проверяю…' : 'Проверить обновления'}
        </button>
      </div>

      {result === 'uptodate' && (
        <div className="note ok-note">У тебя последняя версия — v{appVersion} ✓</div>
      )}
      {result === 'available' && info && (
        <div className="note ok-note upd-available">
          <div>
            Доступна новая версия: <b>v{info.latest}</b> (сейчас v{appVersion})
          </div>
          <button className="btn btn-accent" disabled={stage !== ''} onClick={() => void installUpdate()}>
            {stage === 'download'
              ? 'Скачиваю…'
              : stage === 'install'
                ? 'Устанавливаю…'
                : 'Установить обновление'}
          </button>
        </div>
      )}
      {error && <div className="note bad-note">{error}</div>}
      {stage === 'download' && (
        <div className="note ok-note">Скачиваю обновление — не закрывайте окно…</div>
      )}
      {stage === 'install' && (
        <div className="note ok-note">
          Обновление устанавливается — приложение сейчас закроется и запустится само
          (несколько секунд). Все данные сохранятся.
        </div>
      )}

      {result === 'available' && info?.notes && (
        <pre className="ad-text upd-notes">{info.notes}</pre>
      )}
    </div>
  );
}
