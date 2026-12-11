/**
 * التقييم لكل إطار: المسافة بين نقطة النظر (المنعّمة) والهدف.
 * النتائج موزونة بالزمن، فما تتأثر بمعدل تحديث الشاشة.
 */

export interface Stats {
  /** الزمن المقيَّم (ثانية) */
  scoredTime: number;
  /** الزمن اللي كان فيه نظر مقاس */
  trackedTime: number;
  /** الزمن داخل دائرة الهدف */
  insideTime: number;
  /** مجموع (الخطأ × الزمن) للمتوسط */
  errorTime: number;
}

export interface Summary {
  /** نسبة الوقت داخل دائرة الهدف من الوقت المقاس (0..100) */
  insidePct: number | null;
  /** متوسط الخطأ بالبكسل */
  meanErrorPx: number | null;
  /** نسبة الوقت اللي التقطت فيه الكاميرا النظر (0..100) */
  trackingPct: number | null;
  seconds: number;
}

const empty = (): Stats => ({ scoredTime: 0, trackedTime: 0, insideTime: 0, errorTime: 0 });

export function summarize(s: Stats): Summary {
  return {
    insidePct: s.trackedTime > 0 ? (100 * s.insideTime) / s.trackedTime : null,
    meanErrorPx: s.trackedTime > 0 ? s.errorTime / s.trackedTime : null,
    trackingPct: s.scoredTime > 0 ? (100 * s.trackedTime) / s.scoredTime : null,
    seconds: s.scoredTime,
  };
}

export class ScoreTracker {
  private total = empty();
  private segs = new Map<string, Stats>();

  constructor(public readonly radius: number) {}

  /** gaze = null يعني الكاميرا ما التقطت النظر في هذا الإطار */
  add(dt: number, gaze: { x: number; y: number } | null, target: { x: number; y: number }, segment = ''): boolean | null {
    if (dt <= 0) return null;
    let seg = this.segs.get(segment);
    if (!seg) this.segs.set(segment, (seg = empty()));
    let inside: boolean | null = null;
    for (const s of [this.total, seg]) {
      s.scoredTime += dt;
      if (gaze) {
        const d = Math.hypot(gaze.x - target.x, gaze.y - target.y);
        inside = d <= this.radius;
        s.trackedTime += dt;
        s.errorTime += d * dt;
        if (inside) s.insideTime += dt;
      }
    }
    return inside;
  }

  summary(): Summary {
    return summarize(this.total);
  }

  segments(): { key: string; summary: Summary }[] {
    return [...this.segs.entries()].map(([key, s]) => ({ key, summary: summarize(s) }));
  }
}

/**
 * تلوين الهدف بدون وميض: يتغير اللون فقط إذا ثبتت الحالة الجديدة فترة قصيرة.
 */
export class Hysteresis {
  private state = false;
  private pendingFor = 0;
  constructor(private onDelay = 0.1, private offDelay = 0.2) {}

  update(inside: boolean | null, dt: number): boolean {
    const want = inside === true;
    if (want === this.state) {
      this.pendingFor = 0;
      return this.state;
    }
    this.pendingFor += dt;
    if (this.pendingFor >= (want ? this.onDelay : this.offDelay)) {
      this.state = want;
      this.pendingFor = 0;
    }
    return this.state;
  }
}
