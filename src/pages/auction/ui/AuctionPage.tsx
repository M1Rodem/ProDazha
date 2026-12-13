import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import './auction.css';
import { useApp } from '@/app/providers/StateProvider';
import { fetchHistory, fetchLots, type HistoryResp, type LotsResp } from '@/entities/auction/api';
import { money, timeLeft, moneyCur } from '@/shared/lib/format';
import PriceChart from '@/shared/ui/charts/PriceChart';
import ItemImg from '@/entities/item/ui/ItemImg';
import { Icon } from '@/shared/ui/Icon';

interface AuctionData {
  lots: LotsResp | null;
  history: HistoryResp | null;
}

const REGIONS = ['RU', 'EU', 'NA', 'SEA'];

export default function Auction({ go }: { go: (tab: string) => void }): ReactElement {
  const isDev = import.meta.env.DEV;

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
    [settings],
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

  // ── релизная сборка: вкладка в разработке ──
  if (!isDev) {
    return (
      <div className="page">
        <div className="card">
          <div className="empty-state">
            <Icon name="globe" size={40} />
            <div className="empty-state-title">Скоро</div>
            <div className="muted">Этот раздел появится в приложении позже.</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="card">
        <div className="card-head">
          <div className="card-title">Аукцион</div>
          <div className="head-controls">
            <select
              className="in"
              value={settings.region}
              onChange={(e) => dispatch({ type: 'updateSettings', patch: { region: e.target.value } })}
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              className="btn"
              disabled={loading || !current?.auctionId}
              onClick={() => void load(current.auctionId)}
            >
              <Icon name="refresh" size={15} /> Обновить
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
              Ни у одной позиции нет ID аукциона.{' '}
              <button className="linkbtn" onClick={() => go('settings')}>
                Добавить предметы в настройках
              </button>{' '}
              — поиском по названию (ID подставится сам) или вручную.
            </span>
          </div>
        )}

        {error && (
          <div className="note bad-note">
            <Icon name="warn" size={16} />
            <span>{error}</span>
          </div>
        )}

        {loading && <div className="loading">Загружаю данные аукциона…</div>}

        {!loading && current && !error && (
          <>
            <div className="stat-grid auction-stats">
              <div className="stat">
                <div className="stat-label">Мин. выкуп на аукционе</div>
                <div className="stat-value accent">
                  {minBuyout != null ? moneyCur(minBuyout, settings.currency) : '-'}
                </div>
              </div>
              <div className="stat">
                <div className="stat-label">Последняя цена из истории</div>
                <div className="stat-value">
                  {prices.length ? moneyCur(prices[0], settings.currency) : '-'}
                </div>
              </div>
              <div className="stat">
                <div className="stat-label">Лотов сейчас</div>
                <div className="stat-value">{data.lots?.total ?? '—'}</div>
              </div>
              <div className="stat">
                <div className="stat-label">Обновлено</div>
                <div className="stat-value small">
                  {updatedAt ? new Date(updatedAt).toLocaleTimeString('ru-RU') : '—'}
                </div>
                <div className="stat-sub">
                  авто: {settings.autoRefreshSec > 0 ? `каждые ${settings.autoRefreshSec} с` : 'выкл'}
                </div>
              </div>
            </div>

            <div className="card-title" style={{ marginTop: 14 }}>
              История цен · наведи на точку
            </div>
            <PriceChart points={data.history?.prices ?? []} currency={settings.currency} />

            <div className="card-title" style={{ marginTop: 14 }}>
              Активные лоты
            </div>
            {data.lots?.lots.length ? (
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Кол-во</th>
                      <th>Старт</th>
                      <th>Выкуп</th>
                      <th>Поставлен</th>
                      <th>Закончится</th>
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
                        <td className="mono">{timeLeft(l.endTime)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">Лотов нет.</div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
