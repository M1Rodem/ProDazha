import { useMemo, useState, type ReactElement } from 'react';
import './ads.css';
import { useApp } from '@/app/providers/StateProvider';
import { useI18n } from '@/shared/i18n';
import { netPerUnit } from '@/shared/lib/calc';
import { dot, money, roundForAds, curSuffix } from '@/shared/lib/format';
import type { AdsRound, AdsSource } from '@/entities/settings/model/types';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from '@/shared/ui/Icon';

export default function Ads(): ReactElement {
  const { state, dispatch } = useApp();
  const { items, settings } = state;
  const cur = settings.currency;
  const { t } = useI18n();
  const comm = settings.commission;
  const [copied, setCopied] = useState('');
  const [mode, setMode] = useState<'line' | 'perItem'>('line');

  async function copy(text: string, key: string): Promise<void> {
    try {
      await writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(''), 1200);
    } catch {
      setCopied('');
    }
  }

  // ── строковый генератор: ЗАГОЛОВОК  16.000|7.000|...  ×N ──
  const lineAd = useMemo(() => {
    const src: AdsSource = settings.adsSource;
    const round: AdsRound = settings.adsRound;
    const prices = items
      .filter((i) => i.active)
      .filter((i) => i.buy > 0 || i.sell > 0)
      .sort((a, b) =>
        src === 'buy' ? b.buy - a.buy : src === 'sell' ? b.sell - a.sell : netPerUnit(b.sell, comm) - netPerUnit(a.sell, comm),
      )
      .map((i) => {
        const raw =
          src === 'buy' ? i.buy : src === 'sell' ? i.sell : netPerUnit(i.sell, comm);
        return dot(roundForAds(raw, round));
      });
    const line = prices.join('|');
    const rep = Math.max(1, Math.min(10, settings.adsRepeats));
    return `${settings.adsHeader}   ${Array(rep).fill(line).join('   ')}`;
  }, [items, settings.adsHeader, settings.adsRepeats, settings.adsSource, settings.adsRound, comm]);

  // ── по-предметный режим ──
  const rendered = useMemo(
    () =>
      items
        .filter((i) => i.active)
        .map((i) => ({
        id: i.id,
        name: i.name,
        text: settings.adTemplate
          .replaceAll('{name}', i.name)
          .replaceAll('{buy}', money(i.buy))
          .replaceAll('{sell}', money(i.sell))
          .replaceAll('{lot}', String(i.lotSize))
          .replaceAll('{net}', money(netPerUnit(i.sell, comm)))
          .replaceAll('{cur}', curSuffix(cur).trim()),
      })),
    [items, settings.adTemplate, comm, cur],
  );

  return (
    <div className="page">
      <div className="card">
        <div className="card-head">
          <div className="seg">
            <button
              className={`btn seg-btn ${mode === 'line' ? 'active' : ''}`}
              onClick={() => setMode('line')}
            >
              Прайс-строка
            </button>
            <button
              className={`btn seg-btn ${mode === 'perItem' ? 'active' : ''}`}
              onClick={() => setMode('perItem')}
            >
              По предметам
            </button>
          </div>
          {mode === 'line' ? (
            <button
              className={`btn btn-accent ${copied === '__line' ? 'pulse' : ''}`}
              onClick={() => void copy(lineAd, '__line')}
            >
              <Icon name="copy" size={15} /> {copied === '__line' ? t.ads.copied : t.ads.copyLine}
            </button>
          ) : (
            <button
              className={`btn btn-accent ${copied === '__all' ? 'pulse' : ''}`}
              onClick={() => void copy(rendered.map((r) => `- ${r.name} -\n${r.text}`).join('\n\n'), '__all')}
            >
              <Icon name="copy" size={15} /> Копировать все
            </button>
          )}
        </div>

        {mode === 'line' && (
          <>
            <label className="fld">
              <span>Заголовок (можно [вставлять отряд])</span>
              <input
                className="in"
                value={settings.adsHeader}
                onChange={(e) => dispatch({ type: 'updateSettings', patch: { adsHeader: e.target.value } })}
              />
            </label>
            <div className="two-flds">
              <label className="fld">
                <span>Цены берём из</span>
                <select
                  className="in"
                  value={settings.adsSource}
                  onChange={(e) =>
                    dispatch({ type: 'updateSettings', patch: { adsSource: e.target.value as AdsSource } })
                  }
                >
                  <option value="buy">Закупка (СКУПАЮ)</option>
                  <option value="sell">Продажа (ПРОДАЮ)</option>
                  <option value="net">{t.ads.sourceNet}</option>
                </select>
              </label>
              <label className="fld">
                <span>{t.ads.rounding}</span>
                <select
                  className="in"
                  value={settings.adsRound}
                  onChange={(e) =>
                    dispatch({ type: 'updateSettings', patch: { adsRound: e.target.value as AdsRound } })
                  }
                >
                  <option value="thousand">До тысяч (16.000)</option>
                  <option value="hundred">{t.ads.roundHundred}</option>
                  <option value="exact">{t.ads.roundExact}</option>
                </select>
              </label>
              <label className="fld">
                <span>{t.ads.repeats}</span>
                <input
                  className="in mono"
                  type="number"
                  min={1}
                  max={10}
                  value={settings.adsRepeats}
                  onChange={(e) =>
                    dispatch({
                      type: 'updateSettings',
                      patch: { adsRepeats: Math.max(1, Math.min(10, Number(e.target.value) || 1)) },
                    })
                  }
                />
              </label>
            </div>
            <pre className="ad-text big">{lineAd}</pre>
            <div className="hint muted">
              Порядок цен — от дорогих к дешёвым. Заполняется из прайса автоматически.
            </div>
          </>
        )}

        {mode === 'perItem' && (
          <>
            <label className="fld">
              <span>Шаблон по предмету</span>
              <textarea
                className="in ta"
                rows={3}
                value={settings.adTemplate}
                onChange={(e) =>
                  dispatch({ type: 'updateSettings', patch: { adTemplate: e.target.value } })
                }
              />
            </label>
            <div className="placeholders muted">
              {t.ads.phLabel} <code>{'{name}'}</code> {t.ads.phName}, <code>{'{buy}'}</code>{' '}
              {t.ads.phBuy}, <code>{'{sell}'}</code> {t.ads.phSell}, <code>{'{lot}'}</code>{' '}
              {t.ads.phLot}, <code>{'{net}'}</code> {t.ads.phNet}, <code>{'{cur}'}</code>{' '}
              {t.ads.phCur}
            </div>
            <div className="ads-grid">
              {rendered.map((r) => (
                <div className="card ad-card" key={r.id}>
                  <div className="card-head">
                    <div className="card-title">{r.name}</div>
                    <button
                      className={`btn ${copied === r.id ? 'pulse' : ''}`}
                      onClick={() => void copy(r.text, r.id)}
                    >
                      <Icon name="copy" size={14} /> {copied === r.id ? t.common.done : t.ads.copy}
                    </button>
                  </div>
                  <pre className="ad-text">{r.text}</pre>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
