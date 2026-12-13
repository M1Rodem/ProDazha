import { useId, type ReactElement } from 'react';
import { useI18n } from '@/shared/i18n';
import './charts.css';


interface Props {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  strokeWidth?: number;
}

/** Лёгкий SVG-спарклайн без внешних библиотек */
export default function Sparkline({
  values,
  width = 180,
  height = 46,
  color = 'var(--accent)',
  strokeWidth = 2,
}: Props): ReactElement {
  const gid = useId().replace(/[:]/g, '');
  const { t } = useI18n();

  if (values.length < 2) {
    return (
      <div className="spark-empty" style={{ width, height }}>
        {t.charts.noData}
      </div>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = strokeWidth + 1;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = pad + (1 - (v - min) / span) * (height - pad * 2);
    return { x, y };
  });

  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${pts[0].x.toFixed(1)},${height - 1} ${line} ${pts[pts.length - 1].x.toFixed(1)},${height - 1}`;

  return (
    <svg width={width} height={height} className="spark" aria-hidden>
      <defs>
        <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#g${gid})`} />
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={strokeWidth} fill={color} />
    </svg>
  );
}
