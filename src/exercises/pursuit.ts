/**
 * التتبّع السلس (Smooth Pursuit): هدف يتحرك أفقي، عمودي، دائري، وشكل 8، والسرعة تتدرج.
 * الحركة تعتمد على الزمن الفعلي فقط، فتكون نفسها على 60Hz و144Hz.
 */
import type { ExerciseInstance, Target } from './types';

export type PatternId = 'horizontal' | 'vertical' | 'circle' | 'figure8';
export const PATTERNS: PatternId[] = ['horizontal', 'vertical', 'circle', 'figure8'];
export const PATTERN_NAMES: Record<PatternId, string> = {
  horizontal: 'أفقي',
  vertical: 'عمودي',
  circle: 'دائري',
  figure8: 'شكل 8',
};

const TAU = Math.PI * 2;

/** كل نمط: دالة من الطور u إلى نقطة في [-1,1]، وتبدأ كلها من المنتصف (u=0) */
const PATH: Record<PatternId, (u: number) => { x: number; y: number }> = {
  horizontal: (u) => ({ x: Math.sin(u), y: 0 }),
  vertical: (u) => ({ x: 0, y: Math.sin(u) }),
  // دائرة تمر بالمركز؟ لا — نبدأها من أعلى الدائرة، والانتقال (glide) يوصّل الهدف لها بنعومة
  circle: (u) => ({ x: Math.sin(u), y: -Math.cos(u) }),
  figure8: (u) => ({ x: Math.sin(u), y: Math.sin(2 * u) }),
};

export interface PursuitOptions {
  duration: number;          // ثانية
  patterns: PatternId[];     // بالترتيب، كل نمط يأخذ نفس الحصة من الوقت
  speedStart: number;        // px/s
  speedEnd: number;          // px/s (التدرج خطي عبر الجلسة)
  targetRadius: number;      // px
  /** مدة انتقال الهدف بنعومة لبداية النمط التالي (ثانية، لا تُحسب) */
  glideTime?: number;
  /** نسبة المساحة المستخدمة من الشاشة (هامش آمن حتى ما يحرك المستخدم رأسه) */
  span?: number;
}

export class PursuitExercise implements ExerciseInstance {
  readonly duration: number;
  private t = 0;
  private u = 0;
  private seg = 0;
  private w = 1;
  private h = 1;
  private glideFrom: { x: number; y: number } | null = null;
  private glideLeft = 0;
  private lengthPerRad: Record<string, number> = {};
  private o: Required<PursuitOptions>;

  constructor(opts: PursuitOptions, w: number, h: number) {
    this.o = { glideTime: 1, span: 0.75, ...opts };
    if (!this.o.patterns.length) this.o.patterns = PATTERNS;
    this.duration = opts.duration;
    this.resize(w, h);
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.lengthPerRad = {};
  }

  private segDuration(): number {
    return this.o.duration / this.o.patterns.length;
  }

  private pattern(): PatternId {
    return this.o.patterns[Math.min(this.seg, this.o.patterns.length - 1)];
  }

  /** سعة الحركة بالبكسل لكل نمط، داخل الهامش الآمن */
  private amp(p: PatternId): { ax: number; ay: number } {
    const m = this.o.targetRadius + 16;
    const hw = Math.max(0, Math.min(this.w / 2 - m, (this.w * this.o.span) / 2));
    const hh = Math.max(0, Math.min(this.h / 2 - m, (this.h * this.o.span) / 2));
    if (p === 'circle') {
      const r = Math.min(hw, hh);
      return { ax: r, ay: r };
    }
    if (p === 'figure8') return { ax: hw, ay: Math.min(hh, hw * 0.6) };
    return { ax: hw, ay: hh };
  }

  /** طول المسار لكل راديان (لتحويل السرعة px/s إلى سرعة طور) */
  private lpr(p: PatternId): number {
    if (this.lengthPerRad[p] === undefined) {
      const { ax, ay } = this.amp(p);
      const n = 720;
      let len = 0;
      let prev = PATH[p](0);
      for (let i = 1; i <= n; i++) {
        const q = PATH[p]((TAU * i) / n);
        len += Math.hypot((q.x - prev.x) * ax, (q.y - prev.y) * ay);
        prev = q;
      }
      this.lengthPerRad[p] = len / TAU;
    }
    return this.lengthPerRad[p];
  }

  /** السرعة الحالية (px/s): تدرج خطي من speedStart إلى speedEnd */
  speed(): number {
    const k = Math.min(1, this.t / this.o.duration);
    return this.o.speedStart + (this.o.speedEnd - this.o.speedStart) * k;
  }

  private onPath(): { x: number; y: number } {
    const p = this.pattern();
    const { ax, ay } = this.amp(p);
    const q = PATH[p](this.u);
    return { x: this.w / 2 + q.x * ax, y: this.h / 2 + q.y * ay };
  }

  update(dt: number): void {
    if (dt <= 0 || this.done()) return;
    this.t = Math.min(this.o.duration, this.t + dt);
    if (this.glideLeft > 0) {
      this.glideLeft = Math.max(0, this.glideLeft - dt);
      return;
    }
    // كل نمط له حصة ثابتة من الوقت الكلي (الانتقال ضمن حصة النمط الجديد)
    if (this.t >= (this.seg + 1) * this.segDuration() && this.seg < this.o.patterns.length - 1) {
      // انتقال للنمط التالي: الهدف ينزلق بنعومة لبدايته
      this.glideFrom = this.onPath();
      this.seg++;
      this.u = 0;
      this.glideLeft = this.o.glideTime;
      return;
    }
    const lpr = this.lpr(this.pattern());
    if (lpr > 0) this.u += (this.speed() * dt) / lpr;
  }

  target(): Target {
    const r = this.o.targetRadius;
    if (this.glideLeft > 0 && this.glideFrom) {
      const to = this.onPath();
      const k = 1 - this.glideLeft / this.o.glideTime;
      const e = k * k * (3 - 2 * k); // smoothstep
      return {
        x: this.glideFrom.x + (to.x - this.glideFrom.x) * e,
        y: this.glideFrom.y + (to.y - this.glideFrom.y) * e,
        r,
        scored: false,
      };
    }
    return { ...this.onPath(), r, scored: true };
  }

  label(): string {
    return PATTERN_NAMES[this.pattern()];
  }

  segment(): string {
    return this.pattern();
  }

  elapsed(): number {
    return this.t;
  }

  done(): boolean {
    return this.t >= this.o.duration - 1e-6; // تسامح مع تقريب الأعداد العشرية
  }
}
