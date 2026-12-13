import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useI18n, type Lang } from '@/shared/i18n';

const LANGS: Array<{ id: Lang; label: string }> = [
  { id: 'ru', label: 'RU — Русский' },
  { id: 'en', label: 'EN — English' },
];

/** Переключатель языка интерфейса (футер сайдбара) */
export default function LangSwitch(): ReactElement {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  function closeMenu(): void {
    setOpen(false);
    setClosing(true);
    window.setTimeout(() => setClosing(false), 150);
  }

  useEffect(() => {
    function onDoc(e: MouseEvent): void {
      if (boxRef.current && !boxRef.current.contains(e.target as Node) && open) closeMenu();
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className="lang-switch" ref={boxRef}>
      <button className="lang-btn" title="Язык интерфейса" onClick={() => (open ? closeMenu() : setOpen(true))}>
        {lang.toUpperCase()} <span className="lang-caret">▾</span>
      </button>
      {(open || closing) && (
        <div className={`lang-menu ${closing ? 'closing' : ''}`}>
          {LANGS.map((l) => (
            <button
              key={l.id}
              className={`lang-item ${lang === l.id ? 'active' : ''}`}
              onClick={() => {
                setLang(l.id);
                closeMenu();
              }}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
