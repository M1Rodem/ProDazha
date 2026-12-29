import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { money } from '@/shared/lib/format';
import { useCountUp } from '@/shared/lib/useCountUp';
import { useI18n } from '@/shared/i18n';
import './charts.css';

export interface ChartPoint {
  value: number;
  label: string;
  sub?: string;
  /** строка дельты операции, например «−1 500 000 потрачено» */
  delta?: string;
  deltaPositive?: boolean;
}

interface Props {
  points: ChartPoint[];
  height?: number;
  currency?: string;
  /** подпись значения в тултипе */
  valueLabel?: string;
  /** опорная линия (например, стартовый капитал) */
  baseline?: { value: number; label?: string };
  /** длительность прорисовки линии, мс (повторные отрисовки — короче) */
  drawMs?: number;
}

/** Интерактивная кривая: наведение на точку показывает детали */
export default function LineChart({
  points,
  height = 240,
  currency = '',
  valueLabel,
  baseline,
  drawMs = 1050,
}: Props): ReactElement {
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
    const pts = points;
    const values = pts.map((p) => p.value);
    if (baseline) values.push(baseline.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min) * 0.12 || 100;
    // min/max — реальные значения данных (для подписей);
    // viewMin/viewMax — ось с визуальным паддингом (для отрисовки)
    return { pts, min, max, viewMin: min - pad, viewMax: max + pad };
  }, [points, baseline]);

  const padL = 10;
  const padR = 10;
  const padY = 16;
  const innerW = Math.max(60, width - padL - padR);
  const innerH = height - padY * 2;
  const span = data.viewMax - data.viewMin || 1;

  const xy = (i: number): { x: number; y: number } => ({
    x: padL + (i / Math.max(1, data.pts.length - 1)) * innerW,
    y: padY + (1 - (data.pts[i].value - data.viewMin) / span) * innerH,
  });

  const fillBaseY =
    padY + (1 - ((baseline?.value ?? data.viewMin) - data.viewMin) / span) * innerH;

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
  const tipLeft = hoverXY ? Math.min(Math.max(hoverXY.x, 110), width - 110) : 0;
  // цифра в тултипе перекатывается с предыдущего значения, как в Скупке
  const tipValue = useCountUp(hoverPt ? hoverPt.value : 0);

  if (data.pts.length < 2) {
    return (
      <div className="chart-block" ref={wrapRef}>
        <div className="spark-empty" style={{ width: '100%', height }}>
          {t.charts.needTwoPoints}
        </div>
      </div>
    );
  }

  return (
    <div className="chart-block" ref={wrapRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg width="100%" height={height}>
        <defs>
          <linearGradient id="lcg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* нулевая линия — видна, когда прибыль уходит ниже нуля */}
        {data.viewMin < 0 && data.viewMax > 0 && (
          <line
            x1={padL}
            y1={padY + (1 - (0 - data.viewMin) / span) * innerH}
            x2={padL + innerW}
            y2={padY + (1 - (0 - data.viewMin) / span) * innerH}
            stroke="var(--muted)"
            strokeDasharray="3 5"
            opacity={0.4}
          />
        )}
        {/* опорная линия (стартовый капитал) */}
        {baseline && baseline.value >= data.min && baseline.value <= data.max && (
          <line
            x1={padL}
            y1={padY + (1 - (baseline.value - data.viewMin) / span) * innerH}
            x2={padL + innerW}
            y2={padY + (1 - (baseline.value - data.viewMin) / span) * innerH}
            stroke="var(--muted)"
            strokeDasharray="6 5"
            opacity={0.55}
          />
        )}
        <polygon
          points={`${padL},${fillBaseY.toFixed(1)} ${line.join(' ')} ${padL + innerW},${fillBaseY.toFixed(1)}`}
          fill="url(#lcg)"
        />
        <polyline
          key={`draw-${data.pts.length}-${data.pts[data.pts.length - 1]?.value ?? 0}`}
          points={line.join(' ')}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          className="chart-draw"
          style={{ animationDuration: `${drawMs}ms` }}
        />
        {data.pts.map((_, i) => {
          const { x, y } = xy(i);
          const on = hover === i;
          return (
            <g key={i}>
              {/* ореол: живёт в DOM постоянно — transition анимирует и появление, и исчезновение */}
              <circle
                className="chart-halo"
                cx={x}
                cy={y}
                r={on ? 11 : 5}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.5}
                style={{ opacity: on ? 0.4 : 0 }}
              />
              <circle
                cx={x}
                cy={y}
                r={on ? 5.5 : 3}
                fill={on ? 'var(--accent)' : 'var(--accent-soft)'}
                stroke={on ? 'var(--bg)' : 'var(--accent)'}
                strokeWidth={on ? 2 : 1}
                className="chart-dot"
                style={{ animationDelay: `${(i / Math.max(1, data.pts.length - 1)) * (drawMs / 1050) * 0.9}s` }}
              />
            </g>
          );
        })}
      </svg>

      {hoverPt && hoverXY && (
        <div className="chart-tip mono" style={{ left: tipLeft, top: Math.max(4, hoverXY.y - 110) }}>
          <div className="chart-tip-body" key={hover ?? 'x'}>
            {valueLabel && <div className="muted" style={{ fontSize: 11, marginBottom: 3 }}>{valueLabel}:</div>}
            <div className="chart-tip-price" style={{ color: 'var(--accent)' }}>
              {money(tipValue)}
              {currency && currency !== '—' ? ` ${currency}` : ''}
            </div>
            <div className="muted">{hoverPt.label}</div>
            {hoverPt.sub && <div className="muted">{hoverPt.sub}</div>}
            {hoverPt.delta && (
              <div
                style={{
                  color: hoverPt.deltaPositive ? 'var(--ok)' : 'var(--bad)',
                  fontWeight: 700,
                }}
              >
                {hoverPt.delta}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="chart-axis muted">
        {baseline && (
          <span>
            {baseline.label ? `${baseline.label}: ` : ''}
            {money(baseline.value)}
            {currency && currency !== '—' ? ` ${currency}` : ''}
          </span>
        )}
        <span>{t.charts.min} {money(data.min)}{currency && currency !== '—' ? ` ${currency}` : ''}</span>
        <span>{t.charts.max} {money(data.max)}{currency && currency !== '—' ? ` ${currency}` : ''}</span>
      </div>
    </div>
  );
}
