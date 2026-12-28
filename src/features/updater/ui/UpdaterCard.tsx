import { useEffect, useRef, useState, type ReactElement } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { dismiss, toast } from '@/shared/lib/toast';
import { appVersion } from '@/shared/lib/version';
import { useI18n } from '@/shared/i18n';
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
  const { t } = useI18n();
  const [ver, setVer] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<UpdStage>('');
  const [available, setAvailable] = useState(false);
  const [info, setInfo] = useState<UpdInfo | null>(null);
  const stageToastId = useRef<number | null>(null);

  useEffect(() => {
    appVersion()
      .then(setVer)
      .catch(() => setVer(''));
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
      }>('updater_check', { currentVersion: ver, token: '' });
      if (res.update_available && res.download_url) {
        setInfo({ latest: res.latest, notes: res.notes, download_url: res.download_url });
        setAvailable(true);
        toast(t.updater.available(res.latest));
      } else if (res.update_available && !res.download_url) {
        toast(t.updater.noAsset(res.latest));
      } else {
        toast(t.updater.upToDate(ver));
      }
    } catch (e) {
      toast(t.updater.checkFail(String(e)));
    } finally {
      setBusy(false);
    }
  }

  async function installUpdate(): Promise<void> {
    if (!info?.download_url) return;
    setStage('download');
    stageToast(t.updater.downloadingToast);
    try {
      await invoke('updater_install', { url: info.download_url, token: '' });
      setStage('install');
      stageToast(t.updater.installingToast);
    } catch (e) {
      setStage('');
      clearStageToast();
      toast(t.updater.installFail(String(e)));
    }
  }

  return (
    <div className="updater ray">
      <div className="updater-head">
        <div className="updater-title">
          <div className="card-title">{t.updater.title}</div>
          {ver && <span className="updater-ver">v{ver}</span>}
        </div>
        <button
          className={`btn ${busy || stage !== '' ? 'busy' : ''}`}
          disabled={busy || stage !== '' || !ver}
          onClick={() => void checkUpdate()}
        >
          <Icon name="refresh" size={15} /> {busy ? t.updater.checking : t.updater.check}
        </button>
      </div>
      {!available && <div className="updater-status">{t.updater.checkHint}</div>}

      {available && info && (
        <div className="upd-available">
          <div className="upd-ver-line">
            <Icon name="save" size={15} /> {t.updater.availableNow(info.latest)}
          </div>
          <button className="btn btn-accent" disabled={stage !== ''} onClick={() => void installUpdate()}>
            {stage === 'download'
              ? t.updater.downloading
              : stage === 'install'
                ? t.updater.installing
                : t.updater.install}
          </button>
        </div>
      )}

      {available && info?.notes && (
        <pre className="ad-text upd-notes">{info.notes}</pre>
      )}
    </div>
  );
}
