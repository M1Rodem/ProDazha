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
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent): void {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  return (
    <div className="lang-switch" ref={boxRef}>
      <button className="lang-btn" title="Язык интерфейса" onClick={() => setOpen((o) => !o)}>
        {lang.toUpperCase()} <span className="lang-caret">▾</span>
      </button>
      {open && (
        <div className="lang-menu">
          {LANGS.map((l) => (
            <button
              key={l.id}
              className={`lang-item ${lang === l.id ? 'active' : ''}`}
              onClick={() => {
                setLang(l.id);
                setOpen(false);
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
