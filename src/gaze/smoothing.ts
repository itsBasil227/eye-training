/**
 * تنعيم نقاط النظر. WebGazer فيه تذبذب كبير، فنستخدم:
 * 1) إهمال القفزات الشاذة المفردة (نقطة بعيدة جدًا ما تتكرر)
 * 2) One Euro filter: تنعيم قوي وقت الثبات، وتأخير قليل وقت الحركة السريعة.
 * المرجع: Casiez, Roussel, Vogel (2012) "1€ Filter".
 */
import type { GazePoint } from './GazeProvider';

class LowPass {
  private y: number | null = null;
  filter(x: number, alpha: number): number {
    this.y = this.y === null ? x : alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
  last(): number | null {
    return this.y;
  }
  reset(): void {
    this.y = null;
  }
}

function alpha(cutoffHz: number, dtSec: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtSec);
}

/** One Euro filter لبُعد واحد */
export class OneEuro {
  private x = new LowPass();
  private dx = new LowPass();
  private lastT: number | null = null;

  constructor(
    private minCutoff = 1.0,
    private beta = 0.007,
    private dCutoff = 1.0,
  ) {}

  /** t بالملي ثانية */
  filter(value: number, t: number): number {
    const dt = this.lastT === null ? 1 / 30 : Math.max(1e-3, (t - this.lastT) / 1000);
    this.lastT = t;
    const prev = this.x.last();
    const deriv = prev === null ? 0 : (value - prev) / dt;
    const edx = this.dx.filter(deriv, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.x.filter(value, alpha(cutoff, dt));
  }

  reset(): void {
    this.x.reset();
    this.dx.reset();
    this.lastT = null;
  }
}

export interface SmootherOptions {
  minCutoff?: number;
  beta?: number;
  /** قفزة أكبر من هذا (بكسل) تُعتبر شاذة إذا ما تأكدت في النقطة التالية */
  outlierPx?: number;
}

/** منعّم نقاط النظر (x و y) مع إهمال القفزات الشاذة المفردة */
export class GazeSmoother {
  private fx: OneEuro;
  private fy: OneEuro;
  private last: GazePoint | null = null;
  private pending: GazePoint | null = null;
  private outlierPx: number;

  constructor(opts: SmootherOptions = {}) {
    const minCutoff = opts.minCutoff ?? 0.8;
    const beta = opts.beta ?? 0.004;
    this.fx = new OneEuro(minCutoff, beta);
    this.fy = new OneEuro(minCutoff, beta);
    this.outlierPx = opts.outlierPx ?? 500;
  }

  /** يرجع النقطة المنعّمة، أو آخر نقطة إذا كانت الحالية شاذة */
  push(p: GazePoint): GazePoint | null {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return this.last;
    if (this.last) {
      const jump = Math.hypot(p.x - this.last.x, p.y - this.last.y);
      if (jump > this.outlierPx) {
        // قفزة كبيرة: نقبلها فقط إذا أكدتها النقطة التالية (نظر انتقل فعلًا)
        if (!this.pending || Math.hypot(p.x - this.pending.x, p.y - this.pending.y) > this.outlierPx / 2) {
          this.pending = p;
          return this.last;
        }
        this.fx.reset();
        this.fy.reset();
      }
    }
    this.pending = null;
    const s = { x: this.fx.filter(p.x, p.t), y: this.fy.filter(p.y, p.t), t: p.t };
    this.last = s;
    return s;
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
    this.last = null;
    this.pending = null;
  }
}
