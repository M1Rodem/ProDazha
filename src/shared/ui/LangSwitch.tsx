import { useEffect, useRef, useState, type ReactElement } from 'react';
import { toast } from '@/shared/lib/toast';

const LANGS = [
  { id: 'ru', label: 'RU — Русский' },
  { id: 'en', label: 'EN — English' },
] as const;

type LangId = (typeof LANGS)[number]['id'];

/** Переключатель языка интерфейса (футер сайдбара). Английский — заготовка. */
export default function LangSwitch(): ReactElement {
  const [lang, setLang] = useState<LangId>('ru');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent): void {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  function pick(id: LangId): void {
    if (id === 'en') {
      toast('Английский интерфейс — скоро');
      setOpen(false);
      return;
    }
    setLang(id);
    setOpen(false);
  }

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
              onClick={() => pick(l.id)}
            >
              {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
