/**
 * رسم خطي بسيط (SVG، بدون مكتبات) لسلسلة واحدة عبر الأيام.
 * من اليمين لليسار: الأقدم يمين والأحدث يسار (اتجاه القراءة العربي).
 * التمرير على النقاط يعرض القيمة.
 */
import { useState } from 'react';
import type { DayPoint } from '../storage/store';

export function LineChart({ points, min, max, format, unit }: {
  points: DayPoint[];
  min: number;
  max: number;
  format: (v: number) => string;
  /** وصف المحور الرأسي (للقارئ الآلي) */
  unit: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 520, H = 190, padL = 14, padR = 48, padT = 12, padB = 28;
  const x0 = padL, x1 = W - padR, y0 = padT, y1 = H - padB;
  const n = points.length;
  const X = (i: number) => (n === 1 ? (x0 + x1) / 2 : x1 - ((x1 - x0) * i) / (n - 1));
  const Y = (v: number) => y1 - ((y1 - y0) * (Math.min(max, Math.max(min, v)) - min)) / (max - min || 1);
  const ticks = [min, (min + max) / 2, max];
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ');
  const h = hover !== null ? points[hover] : null;

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`تطور ${unit} عبر الأيام`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x0} x2={x1} y1={Y(t)} y2={Y(t)} className="grid" />
            <text x={x1 + 8} y={Y(t) + 4} className="axis" textAnchor="start" direction="ltr">{format(t)}</text>
          </g>
        ))}
        <text x={(x0 + x1) / 2} y={H - 6} className="axis" textAnchor="middle">الأيام (الأقدم ← الأحدث)</text>
        {n > 1 && <path d={path} className="line" />}
        {points.map((p, i) => (
          <g key={p.day}>
            <circle cx={X(i)} cy={Y(p.value)} r={hover === i ? 6 : 4.5} className="pt" />
            {/* منطقة تمرير أكبر من النقطة */}
            <rect
              x={X(i) - Math.max(10, (x1 - x0) / Math.max(1, n - 1) / 2)}
              y={y0}
              width={Math.max(20, (x1 - x0) / Math.max(1, n - 1))}
              height={y1 - y0}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          </g>
        ))}
        {h && hover !== null && <line x1={X(hover)} x2={X(hover)} y1={y0} y2={y1} className="cross" />}
      </svg>
      {h && hover !== null && (
        <div className="chart-tip" style={{ left: `${(X(hover) / W) * 100}%` }}>
          {h.day} · <b>{format(h.value)}</b> · {h.count} {h.count === 1 ? 'جلسة' : 'جلسات'}
        </div>
      )}
    </div>
  );
}
