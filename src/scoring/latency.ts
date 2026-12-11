/**
 * زمن وصول النظر للهدف بعد ظهوره فجأة (القفزات).
 * الوصول = أول لحظة يدخل فيها النظر دائرة الهدف ويبقى فيها minDwell.
 * تقريبي: الكاميرا ~30 إطار/ثانية والتنعيم يضيف تأخيرًا.
 */

export interface LatencySummary {
  /** وسيط زمن الوصول (ملي ثانية) */
  medianMs: number | null;
  /** نسبة الأهداف اللي وصلها النظر قبل المهلة */
  arrivedPct: number | null;
  count: number;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export class LatencyTracker {
  private onsetT: number | null = null;
  private insideSince: number | null = null;
  private latencies: number[] = [];
  private missed = 0;

  /** timeoutSec: بعدها الهدف يُعتبر فائت؛ minDwellSec: لازم يبقى النظر داخل الدائرة هذي المدة */
  constructor(private timeoutSec = 1.2, private minDwellSec = 0.1) {}

  /** ظهر هدف جديد عند الزمن t (ثانية، ساعة التمرين) */
  onset(t: number): void {
    if (this.onsetT !== null) this.missed++; // ما وصل للهدف السابق
    this.onsetT = t;
    this.insideSince = null;
  }

  /** يُستدعى كل إطار مقيَّم. inside = null إذا ما فيه قياس */
  frame(t: number, inside: boolean | null): void {
    if (this.onsetT === null) return;
    if (t - this.onsetT > this.timeoutSec + this.minDwellSec) {
      this.missed++;
      this.onsetT = null;
      return;
    }
    if (inside) {
      if (this.insideSince === null) this.insideSince = t;
      if (t - this.insideSince >= this.minDwellSec - 1e-9) {
        this.latencies.push((this.insideSince - this.onsetT) * 1000);
        this.onsetT = null;
      }
    } else this.insideSince = null;
  }

  /** ينهي القياس: هدف معلق بدون وصول = ما يُحسب (الجلسة انتهت قبل مهلته) */
  summary(): LatencySummary {
    const count = this.latencies.length + this.missed;
    return {
      medianMs: median(this.latencies),
      arrivedPct: count ? (100 * this.latencies.length) / count : null,
      count,
    };
  }
}
