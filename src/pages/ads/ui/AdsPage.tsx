import { useMemo, useState, type ReactElement } from 'react';
import './ads.css';
import { useApp } from '@/entities/app-state';
import { RU_ADS_HEADER, RU_ADS_TEMPLATE } from '@/entities/app-state/model/state';
import { useI18n } from '@/shared/i18n';
import { netPerUnit } from '@/shared/lib/calc';
import { dot, money, roundForAds, curSuffix } from '@/shared/lib/format';
import type { AdsRound, AdsSource } from '@/entities/settings/model/types';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Icon } from '@/shared/ui/Icon';
import Select from '@/shared/ui/Select';

export default function Ads(): ReactElement {
  const { state, dispatch } = useApp();
  const { items, settings, draft } = state;
  const buyRows = draft.buyRows;
  const cur = settings.currency;
  const { t } = useI18n();
  const comm = settings.commission;
  const [copied, setCopied] = useState('');
  const [mode, setMode] = useState<'line' | 'perItem'>('line');
  // дефолтные тексты — на языке интерфейса (пользовательские правки не трогаем)
  const header = settings.adsHeader === RU_ADS_HEADER ? t.ads.defaultHeader : settings.adsHeader;
  const template = settings.adTemplate === RU_ADS_TEMPLATE ? t.ads.defaultTemplate : settings.adTemplate;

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
    // цена закупки — то, что сейчас введено в Скупке (черновик), иначе сохранённый прайс
    const priceOf = (i: (typeof items)[number]): number =>
      src === 'buy'
        ? (buyRows[i.id]?.price ?? i.buy)
        : src === 'sell'
          ? i.sell
          : netPerUnit(i.sell, comm);
    const prices = items
      .filter((i) => i.active)
      // позиции без цены в строку не попадают
      .filter((i) => priceOf(i) > 0)
      .sort((a, b) => priceOf(b) - priceOf(a))
      .map((i) => dot(roundForAds(priceOf(i), round)));
    const line = prices.join('|');
    const rep = Math.max(1, Math.min(10, settings.adsRepeats));
    return `${header}   ${Array(rep).fill(line).join('   ')}`;
  }, [items, buyRows, header, settings.adsRepeats, settings.adsSource, settings.adsRound, comm]);

  // ── по-предметный режим ──
  const rendered = useMemo(
    () =>
      items
        .filter((i) => i.active)
        .map((i) => ({ i, buy: buyRows[i.id]?.price ?? i.buy }))
        .filter(({ i, buy }) => buy > 0 || i.sell > 0)
        .map(({ i, buy }) => ({
          id: i.id,
          name: i.name,
          text: template
            .replaceAll('{name}', i.name)
            .replaceAll('{buy}', money(buy))
            .replaceAll('{sell}', money(i.sell))
            .replaceAll('{lot}', String(i.lotSize))
            .replaceAll('{net}', money(netPerUnit(i.sell, comm)))
            .replaceAll('{cur}', curSuffix(cur).trim()),
        })),
    [items, buyRows, template, comm, cur],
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
              {t.ads.lineMode}
            </button>
            <button
              className={`btn seg-btn ${mode === 'perItem' ? 'active' : ''}`}
              onClick={() => setMode('perItem')}
            >
              {t.ads.perItemMode}
            </button>
          </div>
          {mode === 'perItem' && (
            <button
              className={`btn btn-accent ${copied === '__all' ? 'pulse' : ''}`}
              onClick={() => void copy(rendered.map((r) => `- ${r.name} -\n${r.text}`).join('\n\n'), '__all')}
            >
              <Icon name="copy" size={15} /> {t.ads.copyAll}
            </button>
          )}
        </div>

        {mode === 'line' && (
          <div className="ads-mode ads-layout" key="line">
            <div className="ads-params">
              <label className="fld">
                <span>{t.ads.header}</span>
                <input
                  className="in"
                  value={header}
                  onChange={(e) => dispatch({ type: 'updateSettings', patch: { adsHeader: e.target.value } })}
                />
              </label>
              <div className="two-flds">
                <div className="fld">
                  <span>{t.ads.source}</span>
                  <Select
                    value={settings.adsSource}
                    options={[
                      { value: 'buy', label: t.ads.sourceBuy },
                      { value: 'sell', label: t.ads.sourceSell },
                      { value: 'net', label: t.ads.sourceNet },
                    ]}
                    onChange={(v) =>
                      dispatch({ type: 'updateSettings', patch: { adsSource: v as AdsSource } })
                    }
                  />
                </div>
                <div className="fld">
                  <span>{t.ads.rounding}</span>
                  <Select
                    value={settings.adsRound}
                    options={[
                      { value: 'thousand', label: t.ads.roundThousand },
                      { value: 'hundred', label: t.ads.roundHundred },
                      { value: 'exact', label: t.ads.roundExact },
                    ]}
                    onChange={(v) =>
                      dispatch({ type: 'updateSettings', patch: { adsRound: v as AdsRound } })
                    }
                  />
                </div>
                <label className="fld">
                  <span>{t.ads.repeats}</span>
                  <input
                    className="in"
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
              <div className="hint muted">{t.ads.lineHint}</div>
            </div>
            <div className="ads-result">
              <div className="ads-result-head">
                <span className="ads-result-label">{t.ads.resultLabel}</span>
                <button
                  className={`btn ads-result-copy ${copied === '__line' ? 'pulse' : ''}`}
                  onClick={() => void copy(lineAd, '__line')}
                >
                  <Icon name="copy" size={14} /> {copied === '__line' ? t.ads.copied : t.ads.copyAll}
                </button>
              </div>
              <div className="ads-result-field">
                <pre className="ad-text big">{lineAd}</pre>
              </div>
              <div className="hint muted ads-chars">
                {lineAd.length} {t.ads.chars}
              </div>
            </div>
          </div>
        )}

        {mode === 'perItem' && (
          <div className="ads-mode" key="perItem">
            <label className="fld">
              <span>{t.ads.template}</span>
              <textarea
                className="in ta"
                rows={3}
                value={template}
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
                <div className="ad-card" key={r.id}>
                  <div className="ad-card-head">
                    <div className="ad-card-name">{r.name}</div>
                    <button
                      className={`btn ad-copy-btn ${copied === r.id ? 'pulse' : ''}`}
                      onClick={() => void copy(r.text, r.id)}
                    >
                      <Icon name="copy" size={14} /> {copied === r.id ? t.common.done : t.ads.copy}
                    </button>
                  </div>
                  <pre className="ad-text">{r.text}</pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
