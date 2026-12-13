import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from 'react';
import type { HistoryPoint } from '@/entities/auction/api';
import { money } from '@/shared/lib/format';
import { useI18n } from '@/shared/i18n';
import './charts.css';

interface Props {
  points: HistoryPoint[];
  currency: string;
  height?: number;
}

/** Интерактивный график истории цен: ховер показывает точку и детали лота */
export default function PriceChart({ points, currency, height = 220 }: Props): ReactElement {
  const { t } = useI18n();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const data = useMemo(() => {
    // свежие первыми в API → разворачиваем: слева старые, справа новые
    const pts = [...points].reverse();
    const prices = pts.map((p) => p.price);
    const min = Math.min(...prices, 0);
    const max = Math.max(...prices, 1);
    return { pts, min, max };
  }, [points]);

  const padL = 8;
  const padR = 8;
  const padY = 14;
  const innerW = Math.max(60, width - padL - padR);
  const innerH = height - padY * 2;
  const span = data.max - data.min || 1;

  const xy = (i: number): { x: number; y: number } => ({
    x: padL + (i / Math.max(1, data.pts.length - 1)) * innerW,
    y: padY + (1 - (data.pts[i].price - data.min) / span) * innerH,
  });

  const line = data.pts.map((_, i) => {
    const { x, y } = xy(i);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  function onMove(e: React.MouseEvent): void {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || data.pts.length === 0) return;
    const x = e.clientX - rect.left - padL;
    const idx = Math.round((x / innerW) * (data.pts.length - 1));
    setHover(Math.max(0, Math.min(data.pts.length - 1, idx)));
  }

  const hoverPt = hover != null && data.pts[hover] ? data.pts[hover] : null;
  const hoverXY = hover != null && data.pts[hover] ? xy(hover) : null;

  // тултип не даём вылезти за края
  const tipLeft = hoverXY ? Math.min(Math.max(hoverXY.x, 90), width - 90) : 0;

  if (data.pts.length < 2) {
    return (
      <div className="chart-block" ref={wrapRef}>
        <div className="spark-empty" style={{ width: '100%', height }}>
          {t.charts.noData}
        </div>
      </div>
    );
  }

  return (
    <div
      className="chart-block"
      ref={wrapRef}
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
    >
      <svg width="100%" height={height} className="price-chart">
        <defs>
          <linearGradient id="pcg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon
          points={`${padL},${height - padY} ${line.join(' ')} ${padL + innerW},${height - padY}`}
          fill="url(#pcg)"
        />
        <polyline
          key={`draw-${data.pts.length}-${data.pts[data.pts.length - 1]?.price ?? 0}`}
          points={line.join(' ')}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          className="chart-draw"
        />
        {hoverXY && (
          <>
            <line
              x1={hoverXY.x}
              y1={padY}
              x2={hoverXY.x}
              y2={height - padY}
              stroke="var(--muted)"
              strokeDasharray="3 4"
              opacity={0.6}
            />
            <circle cx={hoverXY.x} cy={hoverXY.y} r={5} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2} />
          </>
        )}
      </svg>

      {hoverPt && hoverXY && (
        <div
          className="chart-tip mono"
          style={{ left: tipLeft, top: Math.max(6, hoverXY.y - 78) }}
        >
          <div className="chart-tip-price accent">
            {money(hoverPt.price)}
            {currency && currency !== '—' ? ` ${currency}` : ''}
          </div>
          <div className="muted">{t.charts.qty(hoverPt.amount)}</div>
          <div className="muted">
            {new Date(hoverPt.time).toLocaleString('ru-RU', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
      )}

      <div className="chart-axis mono muted">
        <span>мин {money(data.min)}</span>
        <span>макс {money(data.max)}</span>
      </div>
    </div>
  );
}
