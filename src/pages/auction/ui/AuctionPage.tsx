import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import './auction.css';
import { useApp } from '@/entities/app-state';
import { fetchHistory, fetchLots, type HistoryResp, type LotsResp } from '@/entities/auction/api';
import { money, moneyCur, timeLeft } from '@/shared/lib/format';
import { useI18n } from '@/shared/i18n';
import PriceChart from '@/shared/ui/charts/PriceChart';
import Select from '@/shared/ui/Select';
import ItemImg from '@/entities/item/ui/ItemImg';
import { Icon } from '@/shared/ui/Icon';
import type { NavFocus } from '@/shared/lib/nav';

interface AuctionData {
  lots: LotsResp | null;
  history: HistoryResp | null;
}

const REGIONS = ['RU', 'EU', 'NA', 'SEA'];

export default function AuctionPage({ go }: { go: (tab: string, focus?: NavFocus) => void }): ReactElement {
  const isDev = import.meta.env.DEV;
  const { t } = useI18n();

  const { state, dispatch } = useApp();
  const { items, settings } = state;
  const tracked = useMemo(() => items.filter((i) => i.active && i.auctionId), [items]);
  const [idx, setIdx] = useState(0);
  const [data, setData] = useState<AuctionData>({ lots: null, history: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const timer = useRef<number | null>(null);

  const current = tracked[Math.min(idx, Math.max(0, tracked.length - 1))];

  const load = useCallback(
    async (itemId: string, silent = false): Promise<void> => {
      if (!itemId) return;
      if (!silent) setLoading(true);
      setError('');
      try {
        const [lots, history] = await Promise.all([
          fetchLots(settings.region, itemId),
          fetchHistory(settings.region, itemId),
        ]);
        setData({ lots, history });
        setUpdatedAt(Date.now());
      } catch (e) {
        setError(String(e));
        setData({ lots: null, history: null });
      } finally {
        setLoading(false);
      }
    },
    // только регион: смена темы/валюты не должна пересоздавать load (иначе эффект перезагружает данные)
    [settings.region],
  );

  useEffect(() => {
    if (!isDev || !current?.auctionId) {
      setData({ lots: null, history: null });
      return;
    }
    void load(current.auctionId);
  }, [isDev, current?.auctionId, settings.region, load]);

  useEffect(() => {
    if (timer.current) window.clearInterval(timer.current);
    const sec = settings.autoRefreshSec;
    if (isDev && sec > 0 && current?.auctionId) {
      timer.current = window.setInterval(() => void load(current.auctionId, true), sec * 1000);
    }
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [isDev, settings.autoRefreshSec, current?.auctionId, load]);

  const prices = data.history?.prices.map((p) => p.price) ?? [];
  // лоты с выкупом 0 — это аукцион без выкупа (только ставки), в минимуме не учитываем
  const validBuyouts = data.lots?.lots.filter((l) => l.buyoutPrice > 0).map((l) => l.buyoutPrice) ?? [];
  const minBuyout = validBuyouts.length ? Math.min(...validBuyouts) : null;

  function updateSellPrice(): void {
    if (!current || minBuyout == null) return;
    dispatch({ type: 'updateItem', id: current.id, patch: { sell: minBuyout } });
  }

  // ── релизная сборка: компактная заглушка раздела ──
  if (!isDev) {
    return (
      <div className="page auction-soon-page">
        <div className="card auction-soon-card">
          <div className="auction-soon">
            <div className="auction-soon-ico">
              <Icon name="globe" size={22} />
            </div>
            <div className="auction-soon-body">
              <div className="auction-soon-title">{t.auction.soon}</div>
              <div className="muted">{t.auction.soonText}</div>
              <ul className="auction-features">
                {t.auction.soonFeatures.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <div className="auction-tracked">
                <div className="auction-tracked-title">{t.auction.trackedTitle}</div>
                {tracked.length > 0 ? (
                  <div className="auction-tracked-list">
                    {tracked.map((tr) => (
                      <span className="auction-tracked-chip" key={tr.id}>
                        <ItemImg
                          auctionId={tr.auctionId}
                          category={tr.category}
                          name={tr.name}
                          size={20}
                          iconData={tr.iconData}
                        />
                        {tr.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="hint muted">{t.auction.trackedEmpty}</div>
                )}
              </div>
              <div className="auction-soon-foot">
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => go('settings', { addItem: true })}
                >
                  <Icon name="plus" size={15} /> {t.auction.trackedAdd}
                </button>
                <span className="hint muted">{t.auction.soonNote}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">{t.auction.title}</div>
          <div className="head-controls">
            <Select
              value={settings.region}
              options={REGIONS.map((r) => ({ value: r, label: r }))}
              onChange={(v) => dispatch({ type: 'updateSettings', patch: { region: v } })}
            />
            <button
              className="btn"
              disabled={loading || !current?.auctionId}
              onClick={() => void load(current.auctionId)}
            >
              <Icon name="refresh" size={15} /> {t.auction.refresh}
            </button>
            {minBuyout != null && (
              <button
                className="btn btn-accent"
                onClick={updateSellPrice}
                title="Обновить цену продажи позиции минимальным выкупом с аукциона"
              >
                <Icon name="tag" size={15} /> Цена продажи = мин. выкуп
              </button>
            )}
          </div>
        </div>

        {tracked.length > 0 ? (
          <div className="tracked-picker">
            {tracked.map((tr, i) => (
              <button
                key={tr.auctionId}
                className={`btn chip-btn ${current?.auctionId === tr.auctionId ? 'active' : ''}`}
                onClick={() => setIdx(i)}
              >
                <ItemImg
                  auctionId={tr.auctionId}
                  category={tr.category}
                  name={tr.name}
                  size={16}
                  iconData={tr.iconData}
                />
                {tr.name}
              </button>
            ))}
          </div>
        ) : (
          <div className="note warn-note">
            <Icon name="warn" size={16} />
            <span>
              {t.auction.noId(
                <button className="linkbtn" onClick={() => go('settings')}>
                  {t.auction.noIdLink}
                </button>,
              )}
            </span>
          </div>
        )}

        {error && (
          <div className="note bad-note">
            <Icon name="warn" size={16} />
            <span>{error}</span>
          </div>
        )}

        {loading && (
          <div className="skl">
            <div className="skl-row">
              <div className="skeleton" style={{ height: 74 }} />
              <div className="skeleton" style={{ height: 74 }} />
              <div className="skeleton" style={{ height: 74 }} />
              <div className="skeleton" style={{ height: 74 }} />
            </div>
            <div className="skeleton" style={{ height: 220, marginBottom: 14 }} />
            <div className="skeleton" style={{ height: 160 }} />
          </div>
        )}

        {!loading && current && !error && (
          <>
            <div className="stat-grid auction-stats">
              <div className="stat">
                <div className="stat-label">{t.auction.minBuyout}</div>
                <div className="stat-value accent">
                  {minBuyout != null ? moneyCur(minBuyout, settings.currency) : '-'}
                </div>
              </div>
              <div className="stat">
                <div className="stat-label">{t.auction.lastPrice}</div>
                <div className="stat-value">
                  {prices.length ? moneyCur(prices[0], settings.currency) : '-'}
                </div>
              </div>
              <div className="stat">
                <div className="stat-label">{t.auction.lotsNow}</div>
                <div className="stat-value">{data.lots?.total ?? '—'}</div>
              </div>
              <div className="stat">
                <div className="stat-label">{t.auction.updated}</div>
                <div className="stat-value small">
                  {updatedAt ? new Date(updatedAt).toLocaleTimeString('ru-RU') : '—'}
                </div>
                <div className="stat-sub">{t.auction.auto(settings.autoRefreshSec)}</div>
              </div>
            </div>

            <div className="card-title" style={{ marginTop: 14 }}>
              {t.auction.historyTitle}
            </div>
            <PriceChart points={data.history?.prices ?? []} currency={settings.currency} />

            <div className="card-title" style={{ marginTop: 14 }}>
              {t.auction.lotsTitle}
            </div>
            {data.lots?.lots.length ? (
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>{t.auction.thQty}</th>
                      <th>{t.auction.thStart}</th>
                      <th>{t.auction.thBuyout}</th>
                      <th>{t.auction.thPlaced}</th>
                      <th>{t.auction.thEnds}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lots.lots.map((l, i) => (
                      <tr key={i}>
                        <td className="mono">{l.amount}</td>
                        <td className="mono">{money(l.startPrice)}</td>
                        <td className="mono accent">{money(l.buyoutPrice)}</td>
                        <td className="muted">
                          {new Date(l.startTime).toLocaleString('ru-RU', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="mono">{timeLeft(l.endTime, t.timeLeft)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">{t.auction.noLots}</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
