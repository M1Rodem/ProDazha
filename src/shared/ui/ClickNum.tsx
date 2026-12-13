import { useState, type ReactElement, type ReactNode } from 'react';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { useI18n } from '@/shared/i18n';

interface Props {
  raw: number;
  children: ReactNode;
}

/** Кликабельная сумма: копирует число в буфер обмена с короткой подсветкой */
export default function ClickNum({ raw, children }: Props): ReactElement {
  const { t } = useI18n();
  const [flash, setFlash] = useState(false);
  return (
    <span
      className={`click-copy mono ${flash ? 'flash' : ''}`}
      title={t.buy.clickToCopy}
      onClick={async () => {
        try {
          await writeText(String(Math.round(raw)));
          setFlash(true);
          window.setTimeout(() => setFlash(false), 800);
        } catch {
          setFlash(false);
        }
      }}
    >
      {children}
    </span>
  );
}
