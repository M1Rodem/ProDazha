import { useEffect, useRef, useState, type ReactElement } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';
import { dismiss, toast } from '@/shared/lib/toast';
import { Icon } from '@/shared/ui/Icon';
import './updater.css';

type UpdStage = '' | 'download' | 'install';

interface UpdInfo {
  latest: string;
  notes: string;
  download_url: string;
}

/** Карточка обновлений: проверка релизов GitHub, скачивание и авто-установка.
 *  Статусы — тостами; тосты стадий висят, пока длится процесс. */
export default function UpdaterCard(): ReactElement {
  const [appVersion, setAppVersion] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<UpdStage>('');
  const [available, setAvailable] = useState(false);
  const [info, setInfo] = useState<UpdInfo | null>(null);
  const stageToastId = useRef<number | null>(null);

  useEffect(() => {
    getVersion()
      .then(setAppVersion)
      .catch(() => setAppVersion(''));
  }, []);

  function stageToast(text: string): void {
    if (stageToastId.current != null) dismiss(stageToastId.current);
    stageToastId.current = toast(text, 0);
  }

  function clearStageToast(): void {
    if (stageToastId.current != null) {
      dismiss(stageToastId.current);
      stageToastId.current = null;
    }
  }

  async function checkUpdate(): Promise<void> {
    setBusy(true);
    setAvailable(false);
    setInfo(null);
    try {
      const res = await invoke<{
        latest: string;
        update_available: boolean;
        notes: string;
        download_url: string | null;
      }>('updater_check', { currentVersion: appVersion, token: '' });
      if (res.update_available && res.download_url) {
        setInfo({ latest: res.latest, notes: res.notes, download_url: res.download_url });
        setAvailable(true);
        toast(`Доступна новая версия: v${res.latest}`);
      } else if (res.update_available && !res.download_url) {
        toast(`Релиз v${res.latest} есть, но файл установщика не найден`);
      } else {
        toast(`✓ У тебя последняя версия — v${appVersion}`);
      }
    } catch (e) {
      toast(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function installUpdate(): Promise<void> {
    if (!info?.download_url) return;
    setStage('download');
    stageToast('Скачиваю обновление — не закрывайте окно…');
    try {
      await invoke('updater_install', { url: info.download_url, token: '' });
      setStage('install');
      stageToast('Устанавливаю обновление — приложение закроется и запустится само');
    } catch (e) {
      setStage('');
      clearStageToast();
      toast(String(e));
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

      {available && info && (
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

      {available && info?.notes && (
        <pre className="ad-text upd-notes">{info.notes}</pre>
      )}
    </div>
  );
}
