/** منطق المعايرة واختبار الدقة. دوال خالصة. */

export interface Pt {
  x: number;
  y: number;
}

export const CALIBRATION = {
  clicksPerPoint: 5,
  /** هامش النقاط عن الحواف (نسبة من البعد) */
  margin: 0.08,
  /** اختبار الدقة: مدة كل نقطة وبداية جمع العينات (ثانية) */
  testPointSec: 2.2,
  testSettleSec: 0.7,
  /** حدود الحكم على الدقة (%) */
  goodAt: 70,
  okAt: 50,
};

/** 9 نقاط: 3×3 تغطي الشاشة */
export function calibrationPoints(w: number, h: number, margin = CALIBRATION.margin): Pt[] {
  const xs = [margin * w, w / 2, (1 - margin) * w];
  const ys = [margin * h, h / 2, (1 - margin) * h];
  const out: Pt[] = [];
  for (const y of ys) for (const x of xs) out.push({ x: Math.round(x), y: Math.round(y) });
  return out;
}

/** نقاط اختبار الدقة: الوسط + 4 نقاط بين الوسط والزوايا (مختلفة عن نقاط المعايرة) */
export function accuracyTestPoints(w: number, h: number): Pt[] {
  return [
    { x: w / 2, y: h / 2 },
    { x: w * 0.3, y: h * 0.3 },
    { x: w * 0.7, y: h * 0.3 },
    { x: w * 0.3, y: h * 0.7 },
    { x: w * 0.7, y: h * 0.7 },
  ].map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
}

/**
 * نصف قطر "النظر على الهدف". تتبّع الكاميرا خطؤه عادة 100–200 بكسل،
 * فالدائرة تكبر مع حجم الشاشة وما تقل عن 100 بكسل.
 */
export function acceptanceRadius(w: number, h: number): number {
  return Math.max(100, Math.round(0.13 * Math.min(w, h)));
}

export interface PointSamples {
  target: Pt;
  gazes: Pt[];
}

export interface AccuracyResult {
  /** نسبة العينات داخل دائرة القبول (0..100) */
  accuracyPct: number;
  /** متوسط المسافة بين النظر والهدف (بكسل) */
  meanErrorPx: number;
  samples: number;
  perPoint: { target: Pt; meanErrorPx: number | null; insidePct: number | null }[];
  verdict: 'good' | 'ok' | 'poor' | 'nodata';
}

export function scoreAccuracy(points: PointSamples[], radius: number): AccuracyResult {
  let inside = 0, total = 0, errSum = 0;
  const perPoint = points.map((p) => {
    if (!p.gazes.length) return { target: p.target, meanErrorPx: null, insidePct: null };
    let e = 0, ins = 0;
    for (const g of p.gazes) {
      const d = Math.hypot(g.x - p.target.x, g.y - p.target.y);
      e += d;
      if (d <= radius) ins++;
    }
    inside += ins;
    total += p.gazes.length;
    errSum += e;
    return { target: p.target, meanErrorPx: e / p.gazes.length, insidePct: (100 * ins) / p.gazes.length };
  });
  if (!total) return { accuracyPct: 0, meanErrorPx: 0, samples: 0, perPoint, verdict: 'nodata' };
  const accuracyPct = (100 * inside) / total;
  return {
    accuracyPct,
    meanErrorPx: errSum / total,
    samples: total,
    perPoint,
    verdict: accuracyPct >= CALIBRATION.goodAt ? 'good' : accuracyPct >= CALIBRATION.okAt ? 'ok' : 'poor',
  };
}
